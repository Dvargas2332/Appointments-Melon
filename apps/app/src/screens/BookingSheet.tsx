import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";
import { DateTime } from "luxon";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "../context/AuthContext";
import { api, BusinessRecord, Service, Slot } from "../api/client";
import { sharedStyles, palette } from "../styles/theme";
import { dayLabel, formatMoney, formatTime, getErrorMessage, initialsFromName, nextDays, notify } from "../utils";

type Props = {
  business: BusinessRecord;
  onClose: () => void;
  onBooked: () => void;
};

export function BookingSheet({ business, onClose, onBooked }: Props) {
  const { token } = useAuth();
  const { width } = useWindowDimensions();
  const isWide = width >= 720;
  const zone = useMemo(
    () => (DateTime.now().setZone(business.timezone).isValid ? business.timezone : "UTC"),
    [business.timezone],
  );
  const [services, setServices] = useState<Service[]>([]);
  const [serviceId, setServiceId] = useState<string | null>(null);
  const [date, setDate] = useState(() => DateTime.now().setZone(zone).toISODate() ?? "");
  const [slots, setSlots] = useState<Slot[]>([]);
  const [selectedSlot, setSelectedSlot] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [loadingServices, setLoadingServices] = useState(true);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [slotsError, setSlotsError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const days = useMemo(() => nextDays(21, DateTime.now().setZone(zone)), [zone]);
  const service = services.find((item) => item.id === serviceId) ?? null;

  const loadServices = useCallback(async () => {
    setLoadingServices(true);
    setError(null);
    try {
      const data = await api.businesses.services(business.id);
      setServices(data);
      setServiceId((current) => current ?? data[0]?.id ?? null);
    } catch (err) {
      setError(getErrorMessage(err, "No se pudieron cargar los servicios."));
    } finally {
      setLoadingServices(false);
    }
  }, [business.id]);

  useEffect(() => {
    loadServices();
  }, [loadServices]);

  const loadSlots = useCallback(async () => {
    if (!serviceId || !date) {
      setSlots([]);
      return;
    }
    setLoadingSlots(true);
    setSlotsError(null);
    setSelectedSlot(null);
    try {
      const res = await api.businesses.availability(business.id, { date, serviceId });
      setSlots(res.slots ?? []);
    } catch (err) {
      setSlots([]);
      setSlotsError(getErrorMessage(err, "No se pudo consultar la disponibilidad."));
    } finally {
      setLoadingSlots(false);
    }
  }, [business.id, date, serviceId]);

  useEffect(() => {
    loadSlots();
  }, [loadSlots]);

  const formatSlotDay = (iso: string) => {
    const dt = DateTime.fromISO(iso, { zone: business.timezone });
    return dt.isValid ? dayLabel(dt) : iso;
  };

  const submit = async () => {
    if (!token || !serviceId || !selectedSlot) return;
    setSubmitting(true);
    try {
      await api.appointments.create(token, {
        businessId: business.id,
        serviceId,
        startAt: selectedSlot,
        customerNote: note.trim() || undefined,
      });
      notify(
        "Cita reservada",
        `${service?.name ?? "Tu cita"} · ${formatSlotDay(selectedSlot)} a las ${formatTime(selectedSlot, business.timezone)}`,
        "success",
      );
      onBooked();
    } catch (err) {
      notify("No se pudo reservar", getErrorMessage(err, "Prueba con otro horario."), "error");
      await loadSlots();
    } finally {
      setSubmitting(false);
    }
  };

  const dayChips = days.map((day) => {
    const iso = day.toISODate() ?? "";
    const active = iso === date;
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
        <Text style={[styles.dayMonth, active && styles.dayTextActive]}>
          {day.setLocale("es").toFormat("LLL")}
        </Text>
      </Pressable>
    );
  });

  return (
    <View style={[styles.overlay, isWide && styles.overlayWide]}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <View style={[styles.sheet, isWide && styles.sheetWide]}>
        {!isWide && <View style={styles.handle} />}

        <View style={styles.header}>
          {business.logoUrl ? (
            <Image source={{ uri: business.logoUrl }} style={styles.businessLogo} />
          ) : (
            <View style={[styles.businessLogo, styles.businessLogoFallback]}>
              <Text style={styles.businessLogoInitials}>{initialsFromName(business.name)}</Text>
            </View>
          )}
          <View style={{ flex: 1 }}>
            <Text style={styles.title} numberOfLines={1}>{business.name}</Text>
            <Text style={styles.subtitle} numberOfLines={1}>
              {business.category || "Reserva tu cita"}
            </Text>
          </View>
          <Pressable onPress={onClose} hitSlop={10}>
            <Ionicons name="close" size={22} color={palette.text} />
          </Pressable>
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
        >
          <Text style={styles.stepLabel}>1 · Elige el servicio</Text>
          {loadingServices && <ActivityIndicator color={palette.accent} />}
          {error && (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{error}</Text>
              <Pressable onPress={loadServices} style={styles.retryButton}>
                <Text style={styles.retryText}>Reintentar</Text>
              </Pressable>
            </View>
          )}
          {!loadingServices && !error && services.length === 0 && (
            <Text style={styles.muted}>Este negocio todavía no publicó servicios.</Text>
          )}
          {services.map((item) => {
            const active = item.id === serviceId;
            return (
              <Pressable
                key={item.id}
                style={[styles.serviceRow, active && styles.serviceRowActive]}
                onPress={() => setServiceId(item.id)}
              >
                <View style={{ flex: 1 }}>
                  <Text style={[styles.serviceName, active && styles.serviceNameActive]}>{item.name}</Text>
                  <Text style={[styles.serviceMeta, active && styles.serviceMetaActive]}>
                    {item.durationMin} min
                  </Text>
                </View>
                <Text style={[styles.servicePrice, active && styles.serviceNameActive]}>
                  {formatMoney(item.price, business.currency)}
                </Text>
                {active && <Ionicons name="checkmark-circle" size={20} color={palette.accentInk} />}
              </Pressable>
            );
          })}

          <Text style={styles.stepLabel}>2 · Elige el día</Text>
          {isWide ? (
            <View style={styles.dayStripWrap}>{dayChips}</View>
          ) : (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.dayStrip}>
              {dayChips}
            </ScrollView>
          )}

          <Text style={styles.stepLabel}>3 · Elige la hora</Text>
          {loadingSlots && <ActivityIndicator color={palette.accent} />}
          {!loadingSlots && slotsError && (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{slotsError}</Text>
              <Pressable onPress={loadSlots} style={styles.retryButton}>
                <Text style={styles.retryText}>Reintentar</Text>
              </Pressable>
            </View>
          )}
          {!loadingSlots && !slotsError && serviceId && slots.length === 0 && (
            <Text style={styles.muted}>
              No quedan horarios libres ese día. Prueba con otra fecha.
            </Text>
          )}
          {!loadingSlots && !slotsError && !serviceId && (
            <Text style={styles.muted}>Primero elige un servicio.</Text>
          )}
          <View style={styles.slotGrid}>
            {slots.map((slot) => {
              const active = slot.startAt === selectedSlot;
              return (
                <Pressable
                  key={slot.startAt}
                  style={[styles.slot, active && styles.slotActive]}
                  onPress={() => setSelectedSlot(slot.startAt)}
                >
                  <Text style={[styles.slotText, active && styles.slotTextActive]}>
                    {formatTime(slot.startAt, business.timezone)}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={styles.stepLabel}>4 · Nota para el negocio (opcional)</Text>
          <TextInput
            style={[sharedStyles.input, styles.note]}
            value={note}
            onChangeText={setNote}
            placeholder="Ej. primera vez, alergia, referencia"
            multiline
            maxLength={280}
          />
        </ScrollView>

        <View style={styles.footer}>
          <View style={{ flex: 1 }}>
            <Text style={styles.footerLabel}>
              {service ? `${service.name} · ${service.durationMin} min` : "Elige un servicio"}
            </Text>
            <Text style={styles.footerTotal}>
              {service ? formatMoney(service.price, business.currency) : "—"}
            </Text>
          </View>
          <Pressable
            style={[styles.confirmButton, (!selectedSlot || submitting) && styles.confirmDisabled]}
            onPress={submit}
            disabled={!selectedSlot || submitting}
          >
            {submitting ? (
              <ActivityIndicator color="#fff" size="small" />
            ) : (
              <Text style={styles.confirmText}>Reservar</Text>
            )}
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 9500,
    justifyContent: "flex-end",
  },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(0,0,0,0.45)" },
  overlayWide: { justifyContent: "center", alignItems: "center", padding: 24 },
  sheet: {
    backgroundColor: palette.card,
    borderTopLeftRadius: 14,
    borderTopRightRadius: 14,
    paddingHorizontal: 18,
    paddingBottom: 18,
    maxHeight: "92%",
  },
  sheetWide: {
    width: "100%",
    maxWidth: 560,
    borderRadius: 14,
    borderTopLeftRadius: 14,
    borderTopRightRadius: 14,
    paddingHorizontal: 24,
    paddingBottom: 20,
    borderWidth: 1,
    borderColor: palette.border,
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: palette.border,
    alignSelf: "center",
    marginTop: 10,
    marginBottom: 6,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: palette.border,
  },
  title: { fontSize: 18, fontWeight: "800", color: palette.text },
  subtitle: { fontSize: 12, color: palette.muted, marginTop: 2 },
  businessLogo: { width: 40, height: 40, borderRadius: 10, backgroundColor: palette.fill },
  businessLogoFallback: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: palette.accentSoft,
  },
  businessLogoInitials: { fontSize: 14, fontWeight: "600", color: palette.accentLink },
  content: { paddingVertical: 12, gap: 10 },
  stepLabel: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.7,
    color: palette.muted,
    marginTop: 8,
  },
  muted: { fontSize: 13, color: palette.muted },
  serviceRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: palette.border,
    backgroundColor: palette.card,
  },
  serviceRowActive: { backgroundColor: palette.accentLight, borderColor: palette.accentLight },
  serviceName: { fontSize: 14, fontWeight: "700", color: palette.text },
  serviceNameActive: { color: palette.accentInk },
  serviceMeta: { fontSize: 12, color: palette.muted, marginTop: 2 },
  serviceMetaActive: { color: "rgba(31,61,43,0.72)" },
  servicePrice: { fontSize: 14, fontWeight: "700", color: palette.text },
  dayStrip: { gap: 9, paddingVertical: 2 },
  dayStripWrap: { flexDirection: "row", flexWrap: "wrap", gap: 9, paddingVertical: 2 },
  dayChip: {
    width: 64,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: palette.border,
    alignItems: "center",
    backgroundColor: palette.card,
  },
  dayChipActive: { backgroundColor: palette.accentLight, borderColor: palette.accentLight },
  dayDow: { fontSize: 10, color: palette.muted, textTransform: "capitalize" },
  dayNumber: { fontSize: 19, fontWeight: "800", color: palette.text },
  dayMonth: { fontSize: 10, color: palette.muted, textTransform: "capitalize" },
  dayTextActive: { color: palette.accentInk },
  slotGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  slot: {
    minWidth: 74,
    paddingVertical: 9,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: palette.border,
    alignItems: "center",
    backgroundColor: palette.card,
  },
  slotActive: { backgroundColor: palette.accentLight, borderColor: palette.accentLight },
  slotText: { fontSize: 13, fontWeight: "600", color: palette.text },
  slotTextActive: { color: palette.accentInk },
  note: { minHeight: 66, textAlignVertical: "top" },
  footer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: palette.border,
  },
  footerLabel: { fontSize: 12, color: palette.muted },
  footerTotal: { fontSize: 18, fontWeight: "800", color: palette.text },
  confirmButton: {
    backgroundColor: palette.accentLight,
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 26,
    alignItems: "center",
  },
  confirmDisabled: { opacity: 0.45 },
  confirmText: { color: palette.accentInk, fontWeight: "700", fontSize: 15 },
  errorBox: {
    borderWidth: 1,
    borderColor: "#fde8e8",
    backgroundColor: "#fff5f5",
    borderRadius: 10,
    padding: 10,
    gap: 6,
  },
  errorText: { fontSize: 12, color: "#b42318" },
  retryButton: { alignSelf: "flex-start", paddingVertical: 4 },
  retryText: { fontSize: 12, fontWeight: "600", color: palette.accentLink },
});
