import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  View,
  Text,
  Pressable,
  ScrollView,
  ActivityIndicator,
  Platform,
  StyleSheet,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { DateTime } from "luxon";
import { Swipeable } from "react-native-gesture-handler";
import * as Calendar from "expo-calendar";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useAuth } from "../context/AuthContext";
import { api } from "../api/client";
import { sharedStyles, palette, importanceColors, importanceLabels, statusColor, statusLabel } from "../styles/theme";
import { formatDateTime, confirmAction, getErrorMessage, notify } from "../utils";
import { Activity, Appointment, Importance, ScheduleItem, ScheduleSource } from "../types";

const STORAGE_ACTIVITIES = "melon_activities_v1";
const STORAGE_CALENDAR_LINKS = "melon_calendar_links_v1";

type CalendarEventLink = { eventId: string };

async function getWritableCalendarId() {
  try {
    const fallback = await Calendar.getDefaultCalendarAsync();
    if (fallback?.allowsModifications) return fallback.id;
  } catch {
    // Android puede no tener calendario por defecto configurado.
  }

  const calendars = await Calendar.getCalendarsAsync(Calendar.EntityTypes.EVENT);
  const writable =
    calendars.find((cal) => cal.allowsModifications && cal.isPrimary) ??
    calendars.find((cal) => cal.allowsModifications);
  return writable?.id ?? null;
}

type Props = {
  currentZone: string;
  onOpenPreview: (source: ScheduleSource, id: string) => void;
};

export function ClientAgendaScreen({ currentZone, onOpenPreview }: Props) {
  const { token } = useAuth();
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [customActivities, setCustomActivities] = useState<Activity[]>([]);
  const [deviceEvents, setDeviceEvents] = useState<Activity[]>([]);
  const [deviceCalendarEnabled] = useState(true);
  const [isSyncingCalendar, setIsSyncingCalendar] = useState(false);
  const [isAppointmentsLoading, setIsAppointmentsLoading] = useState(false);
  const [urgencyFilter, setUrgencyFilter] = useState<"all" | Importance>("all");

  const fetchAppointments = useCallback(async () => {
    if (!token) return;
    setIsAppointmentsLoading(true);
    try {
      const data = await api.appointments.list(token);
      setAppointments(data as Appointment[]);
    } catch {
      // silently fail
    } finally {
      setIsAppointmentsLoading(false);
    }
  }, [token]);

  useEffect(() => {
    fetchAppointments();
  }, [fetchAppointments]);

  // Load saved activities
  useEffect(() => {
    AsyncStorage.getItem(STORAGE_ACTIVITIES).then((raw) => {
      if (!raw) return;
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setCustomActivities(parsed as Activity[]);
      } catch {
        // ignore
      }
    });
  }, []);

  const syncDeviceCalendar = useCallback(async (silent = false) => {
    if (!deviceCalendarEnabled) return;
    if (Platform.OS === "web") {
      if (!silent) {
        notify(
          "Calendario",
          "La sincronización con el calendario del teléfono solo está disponible en la app móvil.",
          "info",
        );
      }
      return;
    }
    setIsSyncingCalendar(true);
    try {
      const perm = await Calendar.requestCalendarPermissionsAsync();
      if (perm.status !== "granted") {
        if (!silent) {
          notify(
            "Permiso requerido",
            "Activa el acceso al calendario del dispositivo para guardar tus citas.",
            "info",
          );
        }
        return;
      }

      const calendarId = await getWritableCalendarId();
      if (!calendarId) {
        if (!silent) {
          notify("Calendario", "No encontramos un calendario editable en el teléfono.", "error");
        }
        return;
      }

      const rawLinks = await AsyncStorage.getItem(STORAGE_CALENDAR_LINKS);
      let links: Record<string, CalendarEventLink> = {};
      if (rawLinks) {
        try {
          links = JSON.parse(rawLinks) as Record<string, CalendarEventLink>;
        } catch {
          links = {};
        }
      }

      const now = Date.now();
      const isUpcoming = (apt: Appointment) =>
        ["BOOKED", "CONFIRMED"].includes((apt.status || "").toUpperCase()) &&
        new Date(apt.startAt).getTime() > now - 60 * 60 * 1000;

      let created = 0;
      let updated = 0;
      let removed = 0;

      for (const apt of appointments.filter(isUpcoming)) {
        const startDate = new Date(apt.startAt);
        const endDate = new Date(apt.endAt || startDate.getTime() + 30 * 60 * 1000);
        const details = {
          title: `Cita: ${apt.service?.name ?? "Melon"}`,
          startDate,
          endDate,
          notes: `${apt.business?.name ?? "Melon"}\nReservado con Melon`,
          timeZone: apt.business?.timezone,
        };

        const link = links[apt.id];
        if (link) {
          await Calendar.updateEventAsync(link.eventId, details);
          updated += 1;
        } else {
          const eventId = await Calendar.createEventAsync(calendarId, details);
          links[apt.id] = { eventId };
          created += 1;
        }
      }

      for (const aptId of Object.keys(links)) {
        const apt = appointments.find((item) => item.id === aptId);
        if (apt && isUpcoming(apt)) continue;
        try {
          await Calendar.deleteEventAsync(links[aptId].eventId);
          removed += 1;
        } catch {
          // El evento ya se había borrado desde el teléfono.
        }
        delete links[aptId];
      }

      await AsyncStorage.setItem(STORAGE_CALENDAR_LINKS, JSON.stringify(links));

      // Trae los eventos del teléfono, sin duplicar las citas que acabamos de guardar.
      const ownEventIds = new Set(Object.values(links).map((link) => link.eventId));
      const calendars = await Calendar.getCalendarsAsync(Calendar.EntityTypes.EVENT);
      const horizonEnd = new Date(now + 90 * 24 * 60 * 60 * 1000);
      const imported: Activity[] = [];
      for (const cal of calendars) {
        const calEvents = await Calendar.getEventsAsync([cal.id], new Date(now), horizonEnd);
        calEvents.forEach((ev) => {
          if (!ev.startDate || ownEventIds.has(ev.id)) return;
          imported.push({
            id: `cal-${ev.id}`,
            title: ev.title || "Evento calendario",
            note: (ev.notes as string) || (ev.location as string) || undefined,
            startAt: new Date(ev.startDate).toISOString(),
            endAt: ev.endDate ? new Date(ev.endDate).toISOString() : undefined,
            kind: "manual",
            importance: "low",
            calendarEventId: ev.id,
          });
        });
      }
      setDeviceEvents(imported);

      if (!silent) {
        const parts = [`${created} nuevas`, `${updated} actualizadas`];
        if (removed > 0) parts.push(`${removed} quitadas`);
        notify("Calendario del teléfono", `Citas guardadas: ${parts.join(", ")}.`, "success");
      }
    } catch (err: unknown) {
      if (!silent) {
        notify("Calendario", getErrorMessage(err, "No se pudo sincronizar el calendario."), "error");
      }
    } finally {
      setIsSyncingCalendar(false);
    }
  }, [appointments, deviceCalendarEnabled]);

  const scheduleItems = useMemo<ScheduleItem[]>(
    () => [
      ...appointments.map((a) => ({
        source: "appointment" as const,
        id: a.id,
        title: a.business?.name || "Negocio",
        subtitle: a.service?.name || "Servicio",
        startAt: a.startAt,
        status: a.status || "PENDING",
        kind: "cita" as const,
        importance: "medium" as Importance,
        zone: a.business?.timezone,
      })),
      ...customActivities.map((c) => ({
        source: "custom" as const,
        id: c.id,
        title: c.title,
        subtitle: c.note || "",
        note: c.note,
        startAt: c.startAt,
        status: c.kind === "cita" ? "CITA" : "MANUAL",
        kind: c.kind,
        importance: c.importance || ("medium" as Importance),
      })),
      ...(deviceCalendarEnabled
        ? deviceEvents.map((e) => ({
            source: "device" as const,
            id: e.id,
            title: e.title || "Evento calendario",
            subtitle: e.note || "Calendario del dispositivo",
            note: e.note,
            startAt: e.startAt,
            endAt: e.endAt,
            calendarEventId: e.calendarEventId,
            status: "CALENDARIO",
            kind: "manual" as const,
            importance: "low" as Importance,
          }))
        : []),
    ],
    [appointments, customActivities, deviceCalendarEnabled, deviceEvents],
  );

  const filteredSchedule = useMemo(() => {
    const ordered = [...scheduleItems].sort(
      (a, b) => DateTime.fromISO(a.startAt).toMillis() - DateTime.fromISO(b.startAt).toMillis(),
    );
    if (urgencyFilter === "all") return ordered;
    return ordered.filter((i) => i.importance === urgencyFilter);
  }, [scheduleItems, urgencyFilter]);

  const confirmCancelAppointment = useCallback(
    (id: string) => {
      confirmAction(
        "Cancelar cita",
        "¿Quieres cancelar esta cita?",
        "Sí, cancelar",
        async () => {
          if (!token) return;
          try {
            await api.appointments.cancel(token, id);
            await fetchAppointments();
          } catch (err: unknown) {
            notify("Error", getErrorMessage(err, "No se pudo cancelar la cita."), "error");
          }
        },
        true,
      );
    },
    [fetchAppointments, token],
  );

  const confirmDeleteCustomReminder = useCallback(
    (id: string) => {
      confirmAction(
        "Eliminar actividad",
        "¿Quieres eliminar esta actividad?",
        "Eliminar",
        () => {
          setCustomActivities((prev) => {
            const next = prev.filter((a) => a.id !== id);
            AsyncStorage.setItem(STORAGE_ACTIVITIES, JSON.stringify(next)).catch(() => undefined);
            return next;
          });
        },
        true,
      );
    },
    [],
  );

  return (
    <View style={{ gap: 12 }}>
      <View style={sharedStyles.rowBetween}>
        <Text style={styles.sectionTitle}>Próximas citas</Text>
        <Pressable
          style={({ pressed }) => [styles.syncButton, pressed && sharedStyles.pressed]}
          onPress={() => syncDeviceCalendar(false)}
          disabled={isSyncingCalendar || !deviceCalendarEnabled}
        >
          <Text style={sharedStyles.buttonText}>
            {!deviceCalendarEnabled ? "Calendario desactivado" : isSyncingCalendar ? "Sincronizando..." : "Sincronizar"}
          </Text>
        </Pressable>
      </View>

        <View style={sharedStyles.tabRow}>
          {([
            { key: "all", label: "Todas" },
            { key: "high", label: "Alta" },
            { key: "medium", label: "Media" },
            { key: "low", label: "Baja" },
          ] as const).map((opt) => {
            const active = urgencyFilter === opt.key;
            return (
              <Pressable
                key={opt.key}
                style={[sharedStyles.tabButton, active && sharedStyles.tabButtonActive]}
                onPress={() => setUrgencyFilter(opt.key)}
              >
                <Text style={[sharedStyles.tabText, active && sharedStyles.tabTextActive]}>
                  {opt.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {isAppointmentsLoading && <ActivityIndicator color={palette.accent} />}

        <ScrollView
          style={styles.agendaListScroll}
          contentContainerStyle={{ paddingBottom: 2 }}
          nestedScrollEnabled
          showsVerticalScrollIndicator
        >
          {filteredSchedule.map((item, index) => {
            const isDevice = item.source === "device";
            const urgencyTone =
              item.kind === "manual" ? importanceColors[item.importance || "medium"] : statusColor(item.status);
            const tone = isDevice ? "#9ca3af" : urgencyTone;
            const isCustomReminder = item.source === "custom";
            const isAppointment = item.source === "appointment";
            const canCancel =
              isAppointment && ["BOOKED", "CONFIRMED"].includes((item.status || "").toUpperCase());

            const card = (
              <Pressable
                style={({ pressed }) => [
                  styles.sessionRow,
                  index === filteredSchedule.length - 1 && styles.sessionRowLast,
                  pressed && sharedStyles.pressed,
                ]}
                onPress={() => onOpenPreview(item.source, item.id)}
              >
                <View style={{ flex: 1, gap: 4 }}>
                  <View style={sharedStyles.rowBetween}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flex: 1 }}>
                      <View style={[styles.importanceDot, { backgroundColor: tone }]} />
                      <Text style={styles.sessionTitle} numberOfLines={1}>{item.title}</Text>
                    </View>
                    {isAppointment && (
                      <Text style={[styles.statusText, { color: statusColor(item.status) }]}>
                        {statusLabel(item.status)}
                      </Text>
                    )}
                  </View>
                  <Text style={sharedStyles.hint}>{item.subtitle}</Text>
                  <Text style={sharedStyles.hint}>
                    {formatDateTime(item.startAt, item.zone || currentZone)}
                  </Text>
                </View>
                {item.kind === "manual" && (
                  <Text style={[styles.importanceText, { color: tone }]}>
                    {importanceLabels[item.importance || "medium"]}
                  </Text>
                )}
              </Pressable>
            );

            return (
              <View key={item.id}>
                {isCustomReminder || isAppointment ? (
                  <Swipeable
                    renderRightActions={() =>
                      isAppointment ? (
                        canCancel ? (
                          <Pressable
                            style={({ pressed }) => [styles.swipeCancel, pressed && sharedStyles.pressed]}
                            onPress={() => confirmCancelAppointment(item.id)}
                          >
                            <Ionicons name="close-circle-outline" size={22} color="#fff" />
                            <Text style={styles.swipeActionText}>Cancelar</Text>
                          </Pressable>
                        ) : null
                      ) : (
                        <Pressable
                          style={({ pressed }) => [styles.swipeDelete, pressed && sharedStyles.pressed]}
                          onPress={() => confirmDeleteCustomReminder(item.id)}
                        >
                          <Ionicons name="trash-outline" size={22} color="#fff" />
                          <Text style={styles.swipeActionText}>Eliminar</Text>
                        </Pressable>
                      )
                    }
                    rightThreshold={12}
                    friction={2}
                    overshootRight={false}
                  >
                    {card}
                  </Swipeable>
                ) : (
                  card
                )}
              </View>
            );
          })}
          {!filteredSchedule.length && !isAppointmentsLoading && (
            <Text style={styles.empty}>Sin actividades ni citas agendadas.</Text>
          )}
        </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  syncButton: { paddingVertical: 4, paddingHorizontal: 2 },
  sectionTitle: { fontSize: 17, fontWeight: "600", color: palette.text },
  agendaListScroll: {
    maxHeight: 500,
    backgroundColor: palette.card,
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: 12,
    overflow: "hidden",
  },
  sessionRow: {
    flexDirection: "row",
    padding: 12,
    backgroundColor: palette.card,
    borderBottomWidth: 1,
    borderBottomColor: palette.separator,
    gap: 10,
    alignItems: "center",
  },
  sessionRowLast: { borderBottomWidth: 0 },
  sessionTitle: { fontSize: 15, fontWeight: "500", color: palette.text },
  statusText: { fontSize: 12, fontWeight: "500" },
  importanceText: { fontSize: 12, fontWeight: "500" },
  importanceDot: { width: 8, height: 8, borderRadius: 4 },
  empty: { padding: 14, fontSize: 14, color: palette.muted },
  swipeDelete: {
    backgroundColor: palette.danger,
    alignItems: "center",
    justifyContent: "center",
    width: 84,
    gap: 4,
    padding: 8,
  },
  swipeCancel: {
    backgroundColor: palette.warning,
    alignItems: "center",
    justifyContent: "center",
    width: 84,
    gap: 4,
    padding: 8,
  },
  swipeActionText: { color: "#fff", fontSize: 12, fontWeight: "600" },
});
