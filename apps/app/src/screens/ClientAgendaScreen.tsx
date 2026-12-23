import React, { useCallback, useEffect, useMemo, useState } from "react";
import { View, Text, Pressable, ScrollView, ActivityIndicator, Platform, StyleSheet } from "react-native";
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

const activityKey = (userId: string) => `melon_activities_v2_${userId}`;
const calendarLinksKey = (userId: string) => `melon_calendar_links_v2_${userId}`;
type CalendarEventLink = { eventId: string };

async function getWritableCalendarId() {
  try {
    const fallback = await Calendar.getDefaultCalendarAsync();
    if (fallback?.allowsModifications) return fallback.id;
  } catch { /* Android may not have a default calendar. */ }
  const calendars = await Calendar.getCalendarsAsync(Calendar.EntityTypes.EVENT);
  const writable = calendars.find((calendar) => calendar.allowsModifications && calendar.isPrimary)
    ?? calendars.find((calendar) => calendar.allowsModifications);
  return writable?.id ?? null;
}

type Props = {
  currentZone: string;
  onOpenPreview: (source: ScheduleSource, id: string) => void;
};

export function ClientAgendaScreen({ currentZone, onOpenPreview }: Props) {
  const { token, user } = useAuth();
  const userId = user?.id ?? null;
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [customActivities, setCustomActivities] = useState<Activity[]>([]);
  const [isSyncingCalendar, setIsSyncingCalendar] = useState(false);
  const [isAppointmentsLoading, setIsAppointmentsLoading] = useState(false);
  const [urgencyFilter, setUrgencyFilter] = useState<"all" | Importance>("all");

  const fetchAppointments = useCallback(async () => {
    if (!token) return;
    setIsAppointmentsLoading(true);
    try {
      setAppointments(await api.appointments.list(token) as Appointment[]);
    } catch { /* The existing list remains visible. */ }
    finally { setIsAppointmentsLoading(false); }
  }, [token]);

  useEffect(() => { void fetchAppointments(); }, [fetchAppointments]);

  useEffect(() => {
    setCustomActivities([]);
    if (!userId) return;
    let active = true;
    AsyncStorage.getItem(activityKey(userId)).then((raw) => {
      if (!active || !raw) return;
      try {
        const parsed = JSON.parse(raw);
        if (active && Array.isArray(parsed)) setCustomActivities(parsed as Activity[]);
      } catch { /* Ignore corrupt local data. */ }
    }).catch(() => undefined);
    return () => { active = false; };
  }, [userId]);

  const syncDeviceCalendar = useCallback(async () => {
    if (!userId) return;
    if (Platform.OS === "web") {
      notify("Calendario", "La sincronización solo está disponible en la app móvil.", "info");
      return;
    }
    setIsSyncingCalendar(true);
    try {
      const permission = await Calendar.requestCalendarPermissionsAsync();
      if (permission.status !== "granted") {
        notify("Permiso requerido", "Activa el calendario solo si quieres guardar tus citas de Melon.", "info");
        return;
      }
      const calendarId = await getWritableCalendarId();
      if (!calendarId) {
        notify("Calendario", "No encontramos un calendario editable.", "error");
        return;
      }
      const linksKey = calendarLinksKey(userId);
      const rawLinks = await AsyncStorage.getItem(linksKey);
      let links: Record<string, CalendarEventLink> = {};
      if (rawLinks) {
        try { links = JSON.parse(rawLinks) as Record<string, CalendarEventLink>; }
        catch { links = {}; }
      }
      const now = Date.now();
      const isUpcoming = (appointment: Appointment) =>
        ["BOOKED", "CONFIRMED"].includes((appointment.status || "").toUpperCase()) &&
        new Date(appointment.startAt).getTime() > now - 60 * 60 * 1000;
      let created = 0;
      let updated = 0;
      let removed = 0;

      for (const appointment of appointments.filter(isUpcoming)) {
        const startDate = new Date(appointment.startAt);
        const details = {
          title: `Cita: ${appointment.service?.name ?? "Melon"}`,
          startDate,
          endDate: new Date(appointment.endAt || startDate.getTime() + 30 * 60 * 1000),
          notes: `${appointment.business?.name ?? "Melon"}\nReservado con Melon`,
          timeZone: appointment.business?.timezone,
        };
        const link = links[appointment.id];
        if (link) {
          try {
            await Calendar.updateEventAsync(link.eventId, details);
            updated += 1;
            continue;
          } catch { /* Recreate only the Melon-linked event if it disappeared. */ }
        }
        const eventId = await Calendar.createEventAsync(calendarId, details);
        links[appointment.id] = { eventId };
        created += 1;
      }

      for (const appointmentId of Object.keys(links)) {
        const appointment = appointments.find((item) => item.id === appointmentId);
        if (appointment && isUpcoming(appointment)) continue;
        try {
          await Calendar.deleteEventAsync(links[appointmentId].eventId);
          removed += 1;
        } catch { /* It was already removed on the device. */ }
        delete links[appointmentId];
      }
      await AsyncStorage.setItem(linksKey, JSON.stringify(links));
      const parts = [`${created} nuevas`, `${updated} actualizadas`];
      if (removed) parts.push(`${removed} quitadas`);
      notify("Calendario del teléfono", `Citas guardadas: ${parts.join(", ")}.`, "success");
    } catch (error: unknown) {
      notify("Calendario", getErrorMessage(error, "No se pudo sincronizar."), "error");
    } finally {
      setIsSyncingCalendar(false);
    }
  }, [appointments, userId]);

  const scheduleItems = useMemo<ScheduleItem[]>(() => [
    ...appointments.map((appointment) => ({
      source: "appointment" as const,
      id: appointment.id,
      title: appointment.business?.name || "Negocio",
      subtitle: appointment.service?.name || "Servicio",
      startAt: appointment.startAt,
      status: appointment.status || "PENDING",
      kind: "cita" as const,
      importance: "medium" as Importance,
      zone: appointment.business?.timezone,
    })),
    ...customActivities.map((activity) => ({
      source: "custom" as const,
      id: activity.id,
      title: activity.title,
      subtitle: activity.note || "",
      note: activity.note,
      startAt: activity.startAt,
      status: activity.kind === "cita" ? "CITA" : "MANUAL",
      kind: activity.kind,
      importance: activity.importance || ("medium" as Importance),
    })),
  ], [appointments, customActivities]);

  const filteredSchedule = useMemo(() => {
    const ordered = [...scheduleItems].sort(
      (a, b) => DateTime.fromISO(a.startAt).toMillis() - DateTime.fromISO(b.startAt).toMillis(),
    );
    return urgencyFilter === "all" ? ordered : ordered.filter((item) => item.importance === urgencyFilter);
  }, [scheduleItems, urgencyFilter]);

  const confirmCancelAppointment = useCallback((id: string) => {
    confirmAction("Cancelar cita", "¿Quieres cancelar esta cita?", "Sí, cancelar", async () => {
      if (!token) return;
      try { await api.appointments.cancel(token, id); await fetchAppointments(); }
      catch (error: unknown) { notify("Error", getErrorMessage(error, "No se pudo cancelar."), "error"); }
    }, true);
  }, [fetchAppointments, token]);

  const confirmDeleteCustomReminder = useCallback((id: string) => {
    if (!userId) return;
    confirmAction("Eliminar actividad", "¿Quieres eliminar esta actividad?", "Eliminar", () => {
      setCustomActivities((previous) => {
        const next = previous.filter((activity) => activity.id !== id);
        AsyncStorage.setItem(activityKey(userId), JSON.stringify(next)).catch(() => undefined);
        return next;
      });
    }, true);
  }, [userId]);

  return (
    <View style={{ gap: 12 }}>
      <View style={sharedStyles.rowBetween}>
        <Text style={styles.sectionTitle}>Próximas citas</Text>
        <Pressable
          style={({ pressed }) => [styles.syncButton, pressed && sharedStyles.pressed]}
          onPress={() => void syncDeviceCalendar()}
          disabled={isSyncingCalendar || !userId}
        >
          <Text style={sharedStyles.buttonText}>{isSyncingCalendar ? "Sincronizando..." : "Sincronizar"}</Text>
        </Pressable>
      </View>
      <View style={sharedStyles.tabRow}>
        {([
          { key: "all", label: "Todas" },
          { key: "high", label: "Alta" },
          { key: "medium", label: "Media" },
          { key: "low", label: "Baja" },
        ] as const).map((option) => (
          <Pressable
            key={option.key}
            style={[sharedStyles.tabButton, urgencyFilter === option.key && sharedStyles.tabButtonActive]}
            onPress={() => setUrgencyFilter(option.key)}
          >
            <Text style={[sharedStyles.tabText, urgencyFilter === option.key && sharedStyles.tabTextActive]}>
              {option.label}
            </Text>
          </Pressable>
        ))}
      </View>
      {isAppointmentsLoading && <ActivityIndicator color={palette.accent} />}
      <ScrollView
        style={styles.agendaListScroll}
        contentContainerStyle={{ paddingBottom: 2 }}
        nestedScrollEnabled
        showsVerticalScrollIndicator
      >
        {filteredSchedule.map((item, index) => {
          const isAppointment = item.source === "appointment";
          const tone = item.kind === "manual" ? importanceColors[item.importance || "medium"] : statusColor(item.status);
          const canCancel = isAppointment && ["BOOKED", "CONFIRMED"].includes((item.status || "").toUpperCase());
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
                <Text style={sharedStyles.hint}>{formatDateTime(item.startAt, item.zone || currentZone)}</Text>
              </View>
              {item.kind === "manual" && (
                <Text style={[styles.importanceText, { color: tone }]}>{importanceLabels[item.importance || "medium"]}</Text>
              )}
            </Pressable>
          );
          return (
            <View key={item.id}>
              <Swipeable
                renderRightActions={() => isAppointment ? (canCancel ? (
                  <Pressable style={styles.swipeCancel} onPress={() => confirmCancelAppointment(item.id)}>
                    <Ionicons name="close-circle-outline" size={22} color="#fff" />
                    <Text style={styles.swipeActionText}>Cancelar</Text>
                  </Pressable>
                ) : null) : (
                  <Pressable style={styles.swipeDelete} onPress={() => confirmDeleteCustomReminder(item.id)}>
                    <Ionicons name="trash-outline" size={22} color="#fff" />
                    <Text style={styles.swipeActionText}>Eliminar</Text>
                  </Pressable>
                )}
                rightThreshold={12}
                friction={2}
                overshootRight={false}
              >
                {card}
              </Swipeable>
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
    maxHeight: 500, backgroundColor: palette.card, borderWidth: 1,
    borderColor: palette.border, borderRadius: 12, overflow: "hidden",
  },
  sessionRow: {
    flexDirection: "row", padding: 12, backgroundColor: palette.card,
    borderBottomWidth: 1, borderBottomColor: palette.separator, gap: 10, alignItems: "center",
  },
  sessionRowLast: { borderBottomWidth: 0 },
  sessionTitle: { fontSize: 15, fontWeight: "500", color: palette.text },
  statusText: { fontSize: 12, fontWeight: "500" },
  importanceText: { fontSize: 12, fontWeight: "500" },
  importanceDot: { width: 8, height: 8, borderRadius: 4 },
  empty: { padding: 14, fontSize: 14, color: palette.muted },
  swipeDelete: { backgroundColor: palette.danger, alignItems: "center", justifyContent: "center", width: 84, gap: 4, padding: 8 },
  swipeCancel: { backgroundColor: palette.warning, alignItems: "center", justifyContent: "center", width: 84, gap: 4, padding: 8 },
  swipeActionText: { color: "#fff", fontSize: 12, fontWeight: "600" },
});
