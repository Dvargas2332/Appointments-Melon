import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { DateTime } from "luxon";
import { Ionicons } from "@expo/vector-icons";
import { api, AppointmentRecord, AppointmentStatus, BusinessRecord } from "../../api/client";
import { sharedStyles, palette } from "../../styles/theme";
import { confirmAction, dayLabel, formatMoney, formatTime, getErrorMessage, notify } from "../../utils";

type Props = {
  business: BusinessRecord;
  token: string;
};

const STATUS_LABEL: Record<AppointmentStatus, string> = {
  BOOKED: "Pendiente",
  CONFIRMED: "Confirmada",
  COMPLETED: "Completada",
  CANCELLED: "Cancelada",
};

const STATUS_TONE: Record<AppointmentStatus, string> = {
  BOOKED: palette.warning,
  CONFIRMED: palette.accentLink,
  COMPLETED: palette.info,
  CANCELLED: palette.danger,
};

export function BusinessAgenda({ business, token }: Props) {
  const { width } = useWindowDimensions();
  const isWide = width >= 720;
  const zone = useMemo(
    () => (DateTime.now().setZone(business.timezone).isValid ? business.timezone : "UTC"),
    [business.timezone],
  );
  const days = useMemo(() => {
    const base = DateTime.now().setZone(zone).startOf("day");
    return Array.from({ length: 14 }, (_, index) => base.plus({ days: index }));
  }, [zone]);

  const [appointments, setAppointments] = useState<AppointmentRecord[]>([]);
  const [date, setDate] = useState(() => DateTime.now().setZone(zone).toISODate() ?? "");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setError(null);
      try {
        const data = await api.appointments.list(token, business.id);
        setAppointments(data);
      } catch (err) {
        setError(getErrorMessage(err, "No se pudo cargar la agenda."));
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [business.id, token],
  );

  useEffect(() => {
    load();
  }, [load]);

  // La agenda se refresca sola para que una reserva nueva aparezca sin recargar.
  useEffect(() => {
    const id = setInterval(() => load(true), 30_000);
    return () => clearInterval(id);
  }, [load]);

  const dayAppointments = useMemo(
    () =>
      appointments
        .filter((appointment) => appointment.status !== "CANCELLED")
        .filter(
          (appointment) =>
            DateTime.fromISO(appointment.startAt, { zone }).toISODate() === date,
        )
        .sort((a, b) => a.startAt.localeCompare(b.startAt)),
    [appointments, date, zone],
  );

  const revenue = dayAppointments.reduce((total, item) => total + (item.service?.price ?? 0), 0);

  const changeStatus = async (appointment: AppointmentRecord, status: Exclude<AppointmentStatus, "BOOKED">) => {
    setBusyId(appointment.id);
    try {
      await api.appointments.setStatus(token, appointment.id, status);
      await load(true);
    } catch (err) {
      notify("No se pudo actualizar la cita", getErrorMessage(err, "Intenta de nuevo."), "error");
    } finally {
      setBusyId(null);
    }
  };

  const confirmCancel = (appointment: AppointmentRecord) => {
    confirmAction(
      "Cancelar cita",
      `¿Cancelar la cita de ${appointment.customer?.name || appointment.customer?.email || "este cliente"}?`,
      "Sí, cancelar",
      () => changeStatus(appointment, "CANCELLED"),
      true,
    );
  };

  const dayChips = days.map((day) => {
    const iso = day.toISODate() ?? "";
    const active = iso === date;
    const count = appointments.filter(
      (appointment) =>
        appointment.status !== "CANCELLED" &&
        DateTime.fromISO(appointment.startAt, { zone }).toISODate() === iso,
    ).length;
    return (
      <Pressable
        key={iso}
        style={[styles.dayChip, active && styles.dayChipActive]}
        onPress={() => setDate(iso)}
      >
        <Text style={[styles.dayDow, active && styles.dayTextActive]}>
          {day.setLocale("es").toFormat("ccc")}
        </Text>
        <Text style={[styles.dayNumber, active && styles.dayTextActive]}>{day.day}</Text>
        <View style={[styles.dayCount, active && styles.dayCountActive]}>
          <Text style={[styles.dayCountText, active && styles.dayTextActive]}>{count}</Text>
        </View>
      </Pressable>
    );
  });

  return (
    <View style={sharedStyles.card}>
      <View style={sharedStyles.rowBetween}>
        <View>
          <Text style={sharedStyles.sectionTitle}>Citas del día</Text>
          <Text style={sharedStyles.hint}>
            {dayAppointments.length} {dayAppointments.length === 1 ? "cita" : "citas"} ·{" "}
            {formatMoney(revenue, business.currency)}
          </Text>
        </View>
        <Pressable
          style={styles.refreshButton}
          onPress={() => { setRefreshing(true); load(true); }}
          disabled={refreshing}
        >
          {refreshing ? (
            <ActivityIndicator size="small" color={palette.accent} />
          ) : (
            <Ionicons name="refresh" size={18} color={palette.accentLink} />
          )}
        </Pressable>
      </View>

      {isWide ? (
        <View style={styles.dayStripWrap}>{dayChips}</View>
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.dayStrip}>
          {dayChips}
        </ScrollView>
      )}

      {loading && (
        <View style={styles.centered}>
          <ActivityIndicator color={palette.accent} />
        </View>
      )}

      {!loading && error && (
        <View style={styles.errorBox}>
          <Text style={sharedStyles.errorText}>{error}</Text>
          <Pressable onPress={() => load()} style={styles.retryButton}>
            <Text style={styles.retryText}>Reintentar</Text>
          </Pressable>
        </View>
      )}

      {!loading && !error && dayAppointments.length === 0 && (
        <Text style={sharedStyles.label}>
          No hay citas para {dayLabel(DateTime.fromISO(date, { zone }), true)}.
        </Text>
      )}

      {dayAppointments.map((appointment) => {
        const status = appointment.status;
        const busy = busyId === appointment.id;
        return (
          <View key={appointment.id} style={styles.appointmentRow}>
            <View style={styles.timeColumn}>
              <Text style={styles.timeStart}>{formatTime(appointment.startAt, zone)}</Text>
              <Text style={styles.timeEnd}>{formatTime(appointment.endAt, zone)}</Text>
            </View>

            <View style={{ flex: 1, gap: 3 }}>
              <View style={styles.titleRow}>
                <Text style={styles.serviceName} numberOfLines={1}>
                  {appointment.service?.name || "Servicio"}
                </Text>
                <View style={styles.statusRow}>
                  <View style={[styles.statusDot, { backgroundColor: STATUS_TONE[status] }]} />
                  <Text style={[styles.statusText, { color: STATUS_TONE[status] }]}>
                    {STATUS_LABEL[status]}
                  </Text>
                </View>
              </View>

              <Text style={styles.customerName} numberOfLines={1}>
                {appointment.customer?.name || appointment.customer?.email || "Cliente"}
              </Text>

              {!!appointment.customer?.phone && (
                <Pressable
                  onPress={() => Linking.openURL(`tel:${appointment.customer.phone}`)}
                  style={styles.phoneRow}
                >
                  <Ionicons name="call-outline" size={13} color={palette.accent} />
                  <Text style={styles.phoneText}>{appointment.customer.phone}</Text>
                </Pressable>
              )}

              {!!appointment.customerNote && (
                <Text style={styles.note}>“{appointment.customerNote}”</Text>
              )}

              <View style={styles.actions}>
                {status === "BOOKED" && (
                  <Pressable
                    style={[styles.linkAction, busy && styles.disabled]}
                    onPress={() => changeStatus(appointment, "CONFIRMED")}
                    disabled={busy}
                  >
                    <Text style={styles.linkPrimary}>Confirmar</Text>
                  </Pressable>
                )}
                {status === "CONFIRMED" && (
                  <Pressable
                    style={[styles.linkAction, busy && styles.disabled]}
                    onPress={() => changeStatus(appointment, "COMPLETED")}
                    disabled={busy}
                  >
                    <Text style={styles.linkPrimary}>Completar</Text>
                  </Pressable>
                )}
                {(status === "BOOKED" || status === "CONFIRMED") && (
                  <Pressable
                    style={[styles.linkAction, busy && styles.disabled]}
                    onPress={() => confirmCancel(appointment)}
                    disabled={busy}
                  >
                    <Text style={styles.linkSecondary}>Cancelar</Text>
                  </Pressable>
                )}
                {busy && <ActivityIndicator size="small" color={palette.accent} />}
              </View>
            </View>
          </View>
        );
      })}

      <Text style={sharedStyles.hint}>
        La agenda se actualiza sola cada 30 segundos.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  refreshButton: {
    width: 30,
    height: 30,
    alignItems: "center",
    justifyContent: "center",
  },
  dayStrip: { gap: 8, paddingVertical: 4 },
  dayStripWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8, paddingVertical: 4 },
  dayChip: {
    width: 62,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: palette.border,
    alignItems: "center",
    backgroundColor: palette.card,
    gap: 2,
  },
  dayChipActive: { backgroundColor: palette.accentLight, borderColor: palette.accentLight },
  dayDow: { fontSize: 11, color: palette.muted, textTransform: "capitalize" },
  dayNumber: { fontSize: 18, fontWeight: "600", color: palette.text },
  dayCount: {
    minWidth: 0,
    paddingHorizontal: 0,
    backgroundColor: "transparent",
    alignItems: "center",
    justifyContent: "center",
  },
  dayCountActive: { backgroundColor: "transparent" },
  dayCountText: { fontSize: 11, fontWeight: "500", color: palette.muted },
  dayTextActive: { color: palette.accentInk },
  centered: { alignItems: "center", paddingVertical: 12 },
  appointmentRow: {
    flexDirection: "row",
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: palette.border,
  },
  timeColumn: { width: 52, alignItems: "flex-start" },
  timeStart: { fontSize: 14, fontWeight: "800", color: palette.text },
  timeEnd: { fontSize: 11, color: palette.muted },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  serviceName: { flex: 1, fontSize: 14, fontWeight: "700", color: palette.text },
  statusRow: { flexDirection: "row", alignItems: "center", gap: 5 },
  statusDot: { width: 7, height: 7, borderRadius: 4 },
  statusText: { fontSize: 12, fontWeight: "500" },
  customerName: { fontSize: 13, color: palette.text },
  phoneRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  phoneText: { fontSize: 12, color: palette.accentLink, fontWeight: "500" },
  note: { fontSize: 12, color: palette.muted, fontStyle: "italic" },
  actions: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 2 },
  linkAction: { paddingVertical: 4, paddingRight: 12 },
  linkPrimary: { fontSize: 13, fontWeight: "500", color: palette.accentLink },
  linkSecondary: { fontSize: 13, fontWeight: "500", color: palette.muted },
  disabled: { opacity: 0.5 },
  errorBox: {
    borderWidth: 1,
    borderColor: "#fde8e8",
    backgroundColor: "#fff5f5",
    borderRadius: 10,
    padding: 10,
    gap: 6,
  },
  retryButton: { alignSelf: "flex-start" },
  retryText: { fontSize: 12, fontWeight: "600", color: palette.accentLink },
});
