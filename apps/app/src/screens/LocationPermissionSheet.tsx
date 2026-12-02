import React from "react";
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { sharedStyles, palette } from "../styles/theme";

type Props = {
  canAskAgain: boolean;
  onAllow: () => void;
  onClose: () => void;
  onOpenSettings: () => void;
};

export function LocationPermissionSheet({ canAskAgain, onAllow, onClose, onOpenSettings }: Props) {
  const { width } = useWindowDimensions();
  const isWide = width >= 720;

  return (
    <View style={[styles.overlay, isWide && styles.overlayWide]}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <View style={[styles.sheet, isWide && styles.sheetWide]}>
        {!isWide && <View style={styles.handle} />}

        <View style={styles.iconCircle}>
          <Ionicons name="location" size={26} color={palette.accentLink} />
        </View>

        <Text style={styles.title}>Permite tu ubicación</Text>
        <Text style={styles.body}>
          {canAskAgain
            ? "Usamos tu ubicación solo para mostrarte negocios cerca de ti. No la compartimos con los negocios ni la usamos para publicidad."
            : "El permiso quedó denegado. Actívalo en los ajustes del teléfono para ver negocios cerca de ti."}
        </Text>

        <Pressable
          style={({ pressed }) => [styles.allowButton, pressed && sharedStyles.pressed]}
          onPress={canAskAgain ? onAllow : onOpenSettings}
        >
          <Text style={styles.allowText}>
            {canAskAgain ? "Permitir ubicación" : "Abrir ajustes"}
          </Text>
        </Pressable>

        <Pressable style={styles.notNow} onPress={onClose} hitSlop={8}>
          <Text style={styles.notNowText}>Ahora no</Text>
        </Pressable>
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
    zIndex: 9600,
    justifyContent: "flex-end",
  },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(0,0,0,0.45)" },
  overlayWide: { justifyContent: "center", alignItems: "center", padding: 24 },
  sheet: {
    backgroundColor: palette.card,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    paddingHorizontal: 22,
    paddingTop: 22,
    paddingBottom: 18,
    alignItems: "center",
  },
  sheetWide: {
    width: "100%",
    maxWidth: 400,
    borderRadius: 16,
    paddingTop: 26,
    borderWidth: 1,
    borderColor: palette.border,
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: palette.border,
    alignSelf: "center",
    marginBottom: 16,
  },
  iconCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: palette.accentSoft,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  title: { fontSize: 18, fontWeight: "800", color: palette.text, textAlign: "center" },
  body: {
    fontSize: 13,
    lineHeight: 19,
    color: palette.muted,
    textAlign: "center",
    marginTop: 6,
    marginBottom: 18,
    maxWidth: 320,
  },
  allowButton: {
    alignSelf: "stretch",
    backgroundColor: palette.accentLight,
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: "center",
  },
  allowText: { fontSize: 15, fontWeight: "700", color: palette.accentInk },
  notNow: { paddingVertical: 10, marginTop: 2 },
  notNowText: { fontSize: 13, fontWeight: "500", color: palette.muted },
});
