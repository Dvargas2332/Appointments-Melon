import { StyleSheet, Platform } from "react-native";

/**
 * Sistema visual estándar tipo iOS: fondo gris de sistema, superficies blancas,
 * separadores de 1 px, títulos grandes y un único verde de acento.
 */
export const palette = {
  background: "#F2F2F7",
  card: "#FFFFFF",
  fill: "#F2F2F7",
  border: "#E5E5EA",
  separator: "#E5E5EA",
  chevron: "#C7C7CC",
  muted: "#8E8E93",
  text: "#1C1C1E",
  accent: "#3E8E5A",
  accentPastel: "#9DD6AD",
  accentLight: "#B7E4C7",
  accentInk: "#1F3D2B",
  accentLink: "#5FA874",
  accentSoft: "#EDF6F0",
  secondary: "#2F7D4A",
  secondarySoft: "#EAF4EE",
  success: "#34C759",
  warning: "#FF9F0A",
  danger: "#FF3B30",
  info: "#007AFF",
  brandPurple: "#7b5bff",
  brandTeal: "#07c3c9",
};

export const importanceColors: Record<"low" | "medium" | "high", string> = {
  low: "#34C759",
  medium: "#007AFF",
  high: "#FF9500",
};

export const importanceLabels: Record<"low" | "medium" | "high", string> = {
  low: "Baja",
  medium: "Media",
  high: "Alta",
};

export const statusColor = (status?: string) => {
  const normalized = (status || "").toUpperCase();
  if (normalized === "BOOKED") return palette.warning;
  if (normalized === "CONFIRMED") return palette.accent;
  if (normalized === "PENDING") return palette.warning;
  if (normalized === "CANCELLED") return palette.danger;
  if (normalized === "COMPLETED") return palette.info;
  return palette.muted;
};

export const prettyStatus = (status?: string) => {
  if (!status) return "Sin estado";
  return status.replace(/_/g, " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase());
};

const APPOINTMENT_STATUS_LABEL: Record<string, string> = {
  BOOKED: "Pendiente",
  CONFIRMED: "Confirmada",
  COMPLETED: "Completada",
  CANCELLED: "Cancelada",
};

export const statusLabel = (status?: string) => {
  const normalized = (status || "").toUpperCase();
  return APPOINTMENT_STATUS_LABEL[normalized] ?? prettyStatus(status);
};

export const initialsFromName = (name?: string) => {
  if (!name) return "B";
  const parts = name.trim().split(" ").filter(Boolean);
  if (!parts.length) return "B";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
};

export const sharedStyles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: palette.background },
  container: {
    width: "100%",
    maxWidth: 820,
    alignSelf: "center",
    paddingHorizontal: 20,
    paddingVertical: 16,
    gap: 20,
  },
  card: {
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: 12,
    padding: 16,
    gap: 12,
    backgroundColor: palette.card,
  },
  row: { flexDirection: "row", gap: 8, alignItems: "center", flexWrap: "wrap" },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  primaryButton: {
    flex: 1,
    minHeight: 48,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 12,
    backgroundColor: palette.accentLight,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryButtonText: { fontSize: 15, fontWeight: "600", color: palette.accentInk },
  saveButton: {
    alignSelf: "flex-end",
    minWidth: 160,
    minHeight: 40,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: palette.accentLight,
    alignItems: "center",
    justifyContent: "center",
  },
  saveButtonText: { fontSize: 14, fontWeight: "600", color: palette.accentInk },
  secondaryButton: {
    flex: 1,
    minHeight: 48,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: palette.border,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: palette.card,
  },
  secondaryButtonFull: {
    minHeight: 44,
    paddingVertical: 11,
    paddingHorizontal: 16,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: palette.border,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: palette.card,
  },
  buttonText: { fontSize: 15, fontWeight: "600", color: palette.accentLink },
  input: {
    borderWidth: 1,
    borderColor: "#D1D1D6",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    color: palette.text,
    backgroundColor: palette.card,
    minHeight: 44,
  },
  fieldLabel: { fontSize: 12, color: palette.muted, fontWeight: "600", marginTop: 10 },
  hint: { fontSize: 12, color: palette.muted, lineHeight: 17 },
  errorText: { fontSize: 12, color: palette.danger, marginTop: 4 },
  sectionTitle: { fontSize: 17, fontWeight: "600", color: palette.text },
  section: { gap: 8 },
  linkText: { color: palette.accentLink, fontSize: 15, fontWeight: "500" },
  pressed: { opacity: 0.6 },
  mono: { fontFamily: Platform.OS === "ios" ? "Courier" : "monospace", fontSize: 12, color: palette.text },
  tabRow: {
    flexDirection: "row",
    backgroundColor: "#E9E9EB",
    borderRadius: 9,
    padding: 2,
    gap: 0,
  },
  tabButton: {
    flex: 1,
    minHeight: 32,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 7,
    alignItems: "center",
    justifyContent: "center",
  },
  tabClient: {},
  tabBusiness: {},
  tabButtonActive: {
    backgroundColor: "#FFFFFF",
    shadowColor: "#000",
    shadowOpacity: 0.08,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
  },
  tabClientActive: {},
  tabBusinessActive: {},
  tabText: { fontSize: 13, fontWeight: "600", color: palette.text },
  tabClientText: { color: palette.text },
  tabBusinessText: { color: palette.text },
  tabTextActive: { color: palette.text },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: palette.border,
    backgroundColor: palette.card,
  },
  chipActive: {
    borderColor: palette.accentLink,
    backgroundColor: palette.accentSoft,
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  label: { fontSize: 15, color: palette.text },
  title: { fontSize: 34, fontWeight: "700", color: palette.text, letterSpacing: -0.5 },
  subtitle: { fontSize: 15, color: palette.muted },
  selectInput: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    minHeight: 44,
  },
  selectInputText: { fontSize: 15, color: palette.text },
  selectInputPlaceholder: { color: palette.muted },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.32)",
    alignItems: "center",
    justifyContent: "center",
  },
  sheetOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 9000,
    elevation: 90,
    justifyContent: "flex-end",
  },
  sheetBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.32)",
  },
  sheetCard: {
    backgroundColor: palette.card,
    borderTopLeftRadius: 14,
    borderTopRightRadius: 14,
    padding: 20,
    paddingBottom: 32,
    gap: 12,
  },
  sheetHandle: {
    width: 36,
    height: 5,
    borderRadius: 3,
    backgroundColor: "#C7C7CC",
    alignSelf: "center",
    marginBottom: 8,
  },
  sheetHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  sheetTitle: { fontSize: 17, fontWeight: "600", color: palette.text },
  inlinePickerOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 9999,
    elevation: 100,
    justifyContent: "center",
    alignItems: "center",
  },
  inlinePickerCard: {
    width: "88%",
    maxHeight: 420,
    backgroundColor: palette.card,
    borderRadius: 14,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: palette.border,
  },
  inlinePickerHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: palette.border,
  },
  inlinePickerScroll: { maxHeight: 340 },
  inlinePickerItem: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: palette.border,
  },
  inlinePickerItemActive: { backgroundColor: palette.accentSoft },
  inlinePickerItemText: { fontSize: 15, color: palette.text },
  inlinePickerItemTextActive: { color: palette.accentLink, fontWeight: "600" },
  calendarBackdrop: {
    ...StyleSheet.absoluteFillObject,
  },
  calendarCard: {
    width: "92%",
    maxWidth: 360,
    backgroundColor: palette.card,
    borderRadius: 14,
    padding: 16,
    gap: 8,
    borderWidth: 1,
    borderColor: palette.border,
  },
  calendarHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 8 },
  calendarNavBtn: { padding: 4 },
  calendarTitle: { fontSize: 16, fontWeight: "600", color: palette.text },
  calendarSubhead: { fontSize: 12, color: palette.muted },
  calendarGrid: { flexDirection: "row", flexWrap: "wrap", gap: 2 },
  calendarDow: { width: "14.28%", textAlign: "center", fontSize: 11, fontWeight: "600", color: palette.muted, paddingVertical: 4 },
  calendarDay: { width: "14.28%", aspectRatio: 1, alignItems: "center", justifyContent: "center", borderRadius: 7 },
  calendarDayToday: { borderWidth: 1, borderColor: palette.accentLink },
  calendarDayOutside: { opacity: 0.35 },
  calendarDaySelected: { backgroundColor: palette.accentLight },
  calendarDayDisabled: { opacity: 0.25 },
  calendarDayText: { fontSize: 14, color: palette.text },
  calendarDayTextOutside: { color: palette.muted },
  calendarDayTextSelected: { color: palette.accentInk, fontWeight: "600" },
  calendarDayTextDisabled: { color: palette.muted },
  calendarTodayBtn: { flexDirection: "row", gap: 4, alignItems: "center", paddingVertical: 6, paddingHorizontal: 12 },
  calendarTodayText: { color: palette.accentLink, fontWeight: "600", fontSize: 14 },
});
