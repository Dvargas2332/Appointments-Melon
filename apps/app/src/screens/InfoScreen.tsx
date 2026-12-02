import React from "react";
import {
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import Constants from "expo-constants";
import { Ionicons } from "@expo/vector-icons";
import { palette } from "../styles/theme";
import { LEGAL_BASE_URL } from "../utils";

const TERMS_URL = `${LEGAL_BASE_URL}/legal/terms`;
const PRIVACY_URL = `${LEGAL_BASE_URL}/legal/privacy`;
const HELP_EMAIL = "vargas.almengor@gmail.com";
const APP_VERSION = Constants.expoConfig?.version ?? "1.1.0";
const PLATFORM_LABEL =
  Platform.OS === "ios" ? "iOS" : Platform.OS === "android" ? "Android" : "Web";

type Props = {
  onClose: () => void;
  onRequestDelete: () => void;
};

const GUIDES = [
  {
    icon: "calendar-outline" as const,
    title: "Reservar una cita",
    text: "Elige el negocio, el servicio, el día y la hora.",
  },
  {
    icon: "time-outline" as const,
    title: "Cambiar tu horario",
    text: "En Horario edita los días y los turnos, y guarda.",
  },
  {
    icon: "close-circle-outline" as const,
    title: "Cancelar una cita",
    text: "Desliza la cita hacia un lado y elige Cancelar.",
  },
];

export function InfoScreen({ onClose, onRequestDelete }: Props) {
  const { width } = useWindowDimensions();
  const isWide = width >= 720;

  return (
    <View style={[styles.overlay, isWide && styles.overlayWide]}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <View style={[styles.sheet, isWide && styles.sheetWide]}>
        {!isWide && <View style={styles.handle} />}

        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>Ayuda e información</Text>
            <Text style={styles.subtitle}>Guías rápidas, legales y tu cuenta.</Text>
          </View>
          <Pressable onPress={onClose} hitSlop={10} accessibilityLabel="Cerrar">
            <Ionicons name="close" size={20} color={palette.text} />
          </Pressable>
        </View>

        <ScrollView
          style={styles.scroll}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.content}
        >
          <View style={styles.helpCard}>
            <View style={styles.helpIcon}>
              <Ionicons name="chatbubbles-outline" size={20} color={palette.accentLink} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.helpTitle}>¿Necesitas ayuda?</Text>
              <Text style={styles.helpText}>Escríbenos y te respondemos.</Text>
            </View>
            <Pressable
              style={styles.helpButton}
              onPress={() =>
                Linking.openURL(`mailto:${HELP_EMAIL}?subject=${encodeURIComponent("Ayuda con Melon")}`)
              }
            >
              <Text style={styles.helpButtonText}>Escribir</Text>
            </Pressable>
          </View>

          <Text style={styles.sectionLabel}>GUÍAS RÁPIDAS</Text>
          <View style={styles.guides}>
            {GUIDES.map((guide, index) => (
              <View
                key={guide.title}
                style={[styles.guideRow, index === GUIDES.length - 1 && styles.guideRowLast]}
              >
                <View style={styles.guideIcon}>
                  <Ionicons name={guide.icon} size={17} color={palette.accentLink} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.guideTitle}>{guide.title}</Text>
                  <Text style={styles.guideText}>{guide.text}</Text>
                </View>
              </View>
            ))}
          </View>

          <Text style={styles.sectionLabel}>ACERCA DE</Text>
          <View style={styles.row}>
            <View style={styles.rowLeft}>
              <Ionicons name="information-circle-outline" size={20} color={palette.muted} />
              <Text style={styles.rowText}>Versión</Text>
            </View>
            <Text style={styles.valueText}>{APP_VERSION}</Text>
          </View>
          <View style={[styles.row, styles.rowLast]}>
            <View style={styles.rowLeft}>
              <Ionicons name="phone-portrait-outline" size={20} color={palette.muted} />
              <Text style={styles.rowText}>Plataforma</Text>
            </View>
            <Text style={styles.valueText}>{PLATFORM_LABEL}</Text>
          </View>

          <Text style={styles.sectionLabel}>LEGAL</Text>
          <Pressable style={styles.row} onPress={() => Linking.openURL(TERMS_URL)}>
            <View style={styles.rowLeft}>
              <Ionicons name="document-text-outline" size={20} color={palette.muted} />
              <Text style={styles.rowText}>Términos y Condiciones</Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={palette.muted} />
          </Pressable>
          <Pressable style={[styles.row, styles.rowLast]} onPress={() => Linking.openURL(PRIVACY_URL)}>
            <View style={styles.rowLeft}>
              <Ionicons name="shield-checkmark-outline" size={20} color={palette.muted} />
              <Text style={styles.rowText}>Política de Privacidad</Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={palette.muted} />
          </Pressable>

          <Text style={styles.sectionLabel}>CUENTA</Text>
          <Pressable
            style={[styles.row, styles.rowLast, styles.rowDanger]}
            onPress={onRequestDelete}
          >
            <View style={styles.rowLeft}>
              <Ionicons name="trash-outline" size={20} color={palette.danger} />
              <Text style={[styles.rowText, { color: palette.danger }]}>Eliminar mi cuenta</Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={palette.danger} />
          </Pressable>
        </ScrollView>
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
    zIndex: 9000,
    justifyContent: "flex-end",
  },
  overlayWide: { justifyContent: "center", alignItems: "center", padding: 24 },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(0,0,0,0.45)" },
  sheet: {
    backgroundColor: palette.card,
    borderTopLeftRadius: 14,
    borderTopRightRadius: 14,
    paddingHorizontal: 20,
    paddingBottom: 24,
    maxHeight: "88%",
  },
  sheetWide: {
    width: "100%",
    maxWidth: 460,
    borderRadius: 14,
    borderTopLeftRadius: 14,
    borderTopRightRadius: 14,
    paddingHorizontal: 24,
    paddingTop: 4,
    paddingBottom: 24,
    borderWidth: 1,
    borderColor: palette.border,
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: palette.border,
    alignSelf: "center",
    marginTop: 12,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: palette.border,
  },
  title: { fontSize: 18, fontWeight: "800", color: palette.text },
  subtitle: { fontSize: 12, color: palette.muted, marginTop: 2 },
  scroll: { flexShrink: 1 },
  content: { gap: 2, paddingTop: 14 },
  helpCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: palette.border,
    backgroundColor: palette.card,
  },
  helpIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
  },
  helpTitle: { fontSize: 14, fontWeight: "700", color: palette.text },
  helpText: { fontSize: 12, color: palette.muted, marginTop: 1 },
  helpButton: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 9,
    backgroundColor: palette.accentLight,
  },
  helpButtonText: { fontSize: 12, fontWeight: "600", color: palette.accentInk },
  sectionLabel: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.8,
    color: palette.muted,
    marginTop: 18,
    marginBottom: 6,
  },
  guides: {
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: 10,
    overflow: "hidden",
  },
  guideRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    padding: 11,
    borderBottomWidth: 1,
    borderBottomColor: palette.border,
  },
  guideRowLast: { borderBottomWidth: 0 },
  guideIcon: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: palette.accentSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  guideTitle: { fontSize: 13, fontWeight: "600", color: palette.text },
  guideText: { fontSize: 12, color: palette.muted, marginTop: 1, lineHeight: 17 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 12,
    paddingHorizontal: 14,
    backgroundColor: palette.card,
    borderWidth: 1,
    borderColor: palette.border,
    borderBottomWidth: 0,
    borderTopLeftRadius: 10,
    borderTopRightRadius: 10,
  },
  rowLast: {
    borderBottomWidth: 1,
    borderTopLeftRadius: 0,
    borderTopRightRadius: 0,
    borderBottomLeftRadius: 10,
    borderBottomRightRadius: 10,
  },
  rowDanger: { borderColor: "#fde8e8" },
  rowLeft: { flexDirection: "row", alignItems: "center", gap: 10 },
  rowText: { fontSize: 14, color: palette.text },
  valueText: { fontSize: 14, color: palette.muted },
});
