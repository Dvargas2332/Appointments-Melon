import React, { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { MelonLogo } from "../components/MelonLogo";
import { ClientHomeScreen } from "./ClientHomeScreen";
import { PublicBusinessSheet } from "./PublicBusinessSheet";
import { sharedStyles, palette } from "../styles/theme";
import { BusinessRecord } from "../api/client";

type Props = {
  onLogin: () => void;
};

export function PublicDirectoryScreen({ onLogin }: Props) {
  const [selected, setSelected] = useState<BusinessRecord | null>(null);

  return (
    <SafeAreaView style={sharedStyles.safe}>
      <StatusBar style="dark" />
      <ScrollView
        contentContainerStyle={sharedStyles.container}
        nestedScrollEnabled
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.topBar}>
          <View style={styles.brandTitleRow}>
            <MelonLogo size={30} />
            <Text style={styles.brandTitle}>Melon</Text>
          </View>
          <Pressable
            style={styles.loginButton}
            onPress={onLogin}
            accessibilityLabel="Entrar a tu cuenta"
          >
            <Text style={styles.loginButtonText}>Entrar</Text>
          </Pressable>
        </View>

        <View style={styles.pageHeader}>
          <Text style={sharedStyles.title}>Negocios</Text>
          <Text style={styles.pageSubtitle}>Mira quién está disponible y reserva tu cita.</Text>
        </View>

        <ClientHomeScreen onBookBusiness={setSelected} />
      </ScrollView>

      {selected && (
        <PublicBusinessSheet
          business={selected}
          onClose={() => setSelected(null)}
          onLogin={onLogin}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  brandTitleRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  brandTitle: { fontSize: 20, fontWeight: "700", color: palette.text, letterSpacing: -0.3 },
  loginButton: {
    backgroundColor: palette.accentLight,
    borderRadius: 10,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  loginButtonText: { fontSize: 14, fontWeight: "700", color: palette.accentInk },
  pageHeader: { gap: 2, marginTop: -4, marginBottom: 4 },
  pageSubtitle: { fontSize: 15, color: palette.muted },
});
