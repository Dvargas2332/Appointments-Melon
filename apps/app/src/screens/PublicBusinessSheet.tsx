import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { api, BusinessRecord, Service } from "../api/client";
import { sharedStyles, palette } from "../styles/theme";
import { formatMoney, getErrorMessage, initialsFromName } from "../utils";

type Props = {
  business: BusinessRecord;
  onClose: () => void;
  onLogin: () => void;
};

export function PublicBusinessSheet({ business, onClose, onLogin }: Props) {
  const { width } = useWindowDimensions();
  const isWide = width >= 720;
  const [services, setServices] = useState<Service[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.businesses.services(business.id);
      setServices(data);
    } catch (err) {
      setError(getErrorMessage(err, "No se pudieron cargar los servicios."));
    } finally {
      setLoading(false);
    }
  }, [business.id]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <View style={[styles.overlay, isWide && styles.overlayWide]}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <View style={[styles.sheet, isWide && styles.sheetWide]}>
        {!isWide && <View style={styles.handle} />}

        <View style={styles.header}>
          {business.logoUrl ? (
            <Image source={{ uri: business.logoUrl }} style={styles.logo} />
          ) : (
            <View style={[styles.logo, styles.logoFallback]}>
              <Text style={styles.logoText}>{initialsFromName(business.name)}</Text>
            </View>
          )}
          <View style={{ flex: 1 }}>
            <Text style={styles.title} numberOfLines={1}>{business.name}</Text>
            <Text style={styles.subtitle} numberOfLines={1}>
              {business.category || "Negocio"}
            </Text>
          </View>
          <Pressable onPress={onClose} hitSlop={10} accessibilityLabel="Cerrar">
            <Ionicons name="close" size={22} color={palette.text} />
          </Pressable>
        </View>

        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
          {(!!business.address || !!business.phone) && (
            <View style={styles.infoBlock}>
              {!!business.address && (
                <View style={styles.infoRow}>
                  <Ionicons name="location-outline" size={17} color={palette.muted} />
                  <Text style={styles.infoText}>{business.address}</Text>
                </View>
              )}
              {!!business.phone && (
                <View style={styles.infoRow}>
                  <Ionicons name="call-outline" size={17} color={palette.muted} />
                  <Text style={styles.infoText}>{business.phone}</Text>
                </View>
              )}
            </View>
          )}

          <Text style={styles.sectionLabel}>SERVICIOS</Text>

          {loading && <ActivityIndicator color={palette.accent} />}

          {!loading && error && (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{error}</Text>
              <Pressable onPress={load} style={styles.retryButton}>
                <Text style={styles.retryText}>Reintentar</Text>
              </Pressable>
            </View>
          )}

          {!loading && !error && services.length === 0 && (
            <Text style={styles.muted}>Este negocio todavía no publicó servicios.</Text>
          )}

          {!loading &&
            !error &&
            services.map((service) => (
              <View key={service.id} style={styles.serviceRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.serviceName}>{service.name}</Text>
                  <Text style={styles.serviceMeta}>{service.durationMin} min</Text>
                </View>
                <Text style={styles.servicePrice}>
                  {formatMoney(service.price, business.currency)}
                </Text>
              </View>
            ))}
        </ScrollView>

        <View style={styles.footer}>
          <Text style={styles.footerHint}>Crea tu cuenta gratis para reservar.</Text>
          <Pressable style={styles.cta} onPress={onLogin}>
            <Text style={styles.ctaText}>Entrar para reservar</Text>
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
    maxHeight: "88%",
  },
  sheetWide: {
    width: "100%",
    maxWidth: 520,
    borderRadius: 14,
    borderTopLeftRadius: 14,
    borderTopRightRadius: 14,
    paddingHorizontal: 22,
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
    marginBottom: 4,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: palette.border,
  },
  logo: { width: 44, height: 44, borderRadius: 12, backgroundColor: palette.fill },
  logoFallback: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: palette.accentSoft,
  },
  logoText: { fontSize: 16, fontWeight: "600", color: palette.accentLink },
  title: { fontSize: 18, fontWeight: "800", color: palette.text },
  subtitle: { fontSize: 12, color: palette.muted, marginTop: 2 },
  content: { paddingVertical: 12, gap: 8 },
  infoBlock: {
    backgroundColor: palette.background,
    borderRadius: 10,
    padding: 10,
    gap: 6,
  },
  infoRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  infoText: { flex: 1, fontSize: 13, color: palette.text },
  sectionLabel: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.7,
    color: palette.muted,
    marginTop: 6,
  },
  muted: { fontSize: 13, color: palette.muted },
  serviceRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: palette.border,
  },
  serviceName: { fontSize: 14, fontWeight: "600", color: palette.text },
  serviceMeta: { fontSize: 12, color: palette.muted, marginTop: 2 },
  servicePrice: { fontSize: 14, fontWeight: "700", color: palette.text },
  footer: {
    gap: 8,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: palette.border,
  },
  footerHint: { fontSize: 12, color: palette.muted, textAlign: "center" },
  cta: {
    backgroundColor: palette.accentLight,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
  },
  ctaText: { fontSize: 15, fontWeight: "700", color: palette.accentInk },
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
