import React from "react";
import { View, Text, Pressable, Modal, Platform, StyleSheet } from "react-native";
import { DateTime } from "luxon";
import { Ionicons } from "@expo/vector-icons";
import { palette } from "../styles/theme";

type Props = {
  visible: boolean;
  onClose: () => void;
  month: DateTime;
  onPrev: () => void;
  onNext: () => void;
  days: DateTime[];
  onSelect: (iso: string) => void;
  selectedIso?: string;
  disabledIso?: (iso: string) => boolean;
};

const WEEKDAY_LABELS = ["L", "M", "X", "J", "V", "S", "D"];

export function DatePickerModal({ visible, onClose, month, onPrev, onNext, days, onSelect, selectedIso, disabledIso }: Props) {
  if (!visible) return null;

  const todayIso = DateTime.now().toISODate() || "";
  const todayDisabled = !todayIso || (!!disabledIso && disabledIso(todayIso));
  const monthLabelRaw = month.setLocale("es").toFormat("LLLL yyyy");
  const monthLabel = monthLabelRaw ? monthLabelRaw[0].toUpperCase() + monthLabelRaw.slice(1) : month.toFormat("LLLL yyyy");

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
      presentationStyle={Platform.OS === "ios" ? "overFullScreen" : undefined}
    >
      <View style={styles.overlay}>
        <Pressable style={StyleSheet.absoluteFillObject} onPress={onClose} />
        <View style={styles.card}>
          <View style={styles.header}>
            <Pressable onPress={onPrev} style={styles.navButton} hitSlop={10} accessibilityLabel="Mes anterior">
              <Ionicons name="chevron-back" size={20} color={palette.text} />
            </Pressable>
            <View style={styles.headerTitle}>
              <Text style={styles.title}>{monthLabel}</Text>
              <Text style={styles.subtitle}>Selecciona una fecha</Text>
            </View>
            <Pressable onPress={onNext} style={styles.navButton} hitSlop={10} accessibilityLabel="Mes siguiente">
              <Ionicons name="chevron-forward" size={20} color={palette.text} />
            </Pressable>
          </View>

          <View style={styles.weekRow}>
            {WEEKDAY_LABELS.map((label) => (
              <Text key={label} style={styles.weekLabel}>{label}</Text>
            ))}
          </View>

          <View style={styles.grid}>
            {days.map((day) => {
              const iso = day.toISODate() || "";
              const isSelected = !!selectedIso && iso === selectedIso;
              const isDisabled = !!disabledIso && !!iso && disabledIso(iso);
              const isToday = !!iso && iso === todayIso;
              const isOutside = day.month !== month.month || day.year !== month.year;

              return (
                <View key={iso} style={styles.cell}>
                  <Pressable
                    style={[
                      styles.day,
                      isToday && !isSelected && styles.dayToday,
                      isSelected && styles.daySelected,
                      isDisabled && styles.dayDisabled,
                    ]}
                    onPress={() => !isDisabled && onSelect(iso)}
                    disabled={isDisabled}
                  >
                    <Text
                      style={[
                        styles.dayText,
                        isOutside && styles.dayTextOutside,
                        isSelected && styles.dayTextSelected,
                        isDisabled && styles.dayTextDisabled,
                      ]}
                    >
                      {String(day.day)}
                    </Text>
                  </Pressable>
                </View>
              );
            })}
          </View>

          <View style={styles.footer}>
            <Pressable
              style={styles.footerButton}
              onPress={() => !todayDisabled && onSelect(todayIso)}
              disabled={todayDisabled}
            >
              <Ionicons name="today-outline" size={17} color={todayDisabled ? palette.chevron : palette.accentLink} />
              <Text style={[styles.todayText, todayDisabled && styles.todayTextDisabled]}>Hoy</Text>
            </Pressable>
            <Pressable style={styles.footerButton} onPress={onClose}>
              <Text style={styles.closeText}>Cerrar</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.32)",
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
  },
  card: {
    width: "100%",
    maxWidth: 380,
    backgroundColor: palette.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: palette.border,
    paddingHorizontal: 16,
    paddingBottom: 6,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: palette.border,
  },
  headerTitle: { alignItems: "center", gap: 1 },
  navButton: { width: 32, height: 32, alignItems: "center", justifyContent: "center" },
  title: { fontSize: 17, fontWeight: "600", color: palette.text },
  subtitle: { fontSize: 12, color: palette.muted },
  weekRow: { flexDirection: "row", paddingTop: 10, paddingBottom: 6 },
  weekLabel: {
    width: "14.2857%",
    textAlign: "center",
    fontSize: 11,
    fontWeight: "600",
    color: palette.muted,
  },
  grid: { flexDirection: "row", flexWrap: "wrap", rowGap: 2 },
  cell: { width: "14.2857%", height: 42, alignItems: "center", justifyContent: "center" },
  day: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  dayToday: { borderWidth: 1, borderColor: palette.accentLink },
  daySelected: { backgroundColor: palette.accentLight },
  dayDisabled: { opacity: 0.3 },
  dayText: { fontSize: 15, color: palette.text },
  dayTextOutside: { color: "#C7C7CC" },
  dayTextSelected: { color: palette.accentInk, fontWeight: "600" },
  dayTextDisabled: { color: palette.muted },
  footer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 6,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: palette.border,
  },
  footerButton: { flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 8, paddingHorizontal: 4 },
  todayText: { fontSize: 15, fontWeight: "500", color: palette.accentLink },
  todayTextDisabled: { color: palette.chevron },
  closeText: { fontSize: 15, fontWeight: "600", color: palette.text },
});
