import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  View,
  Text,
  TextInput,
  Pressable,
  ActivityIndicator,
  Image,
  Linking,
  ScrollView,
  StyleSheet,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as Location from "expo-location";
import { api, BusinessRecord } from "../api/client";
import { sharedStyles, palette } from "../styles/theme";
import { getErrorMessage, getCountryDisplayName, initialsFromName, notify } from "../utils";
import { DeviceLocationInfo } from "../types";
import { LocationPermissionSheet } from "./LocationPermissionSheet";

type Props = {
  onBookBusiness: (business: BusinessRecord) => void;
};

export function ClientHomeScreen({ onBookBusiness }: Props) {
  const [businesses, setBusinesses] = useState<BusinessRecord[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [deviceLocation, setDeviceLocation] = useState<DeviceLocationInfo | null>(null);
  const [canAskLocationAgain, setCanAskLocationAgain] = useState(true);
  const [showLocationSheet, setShowLocationSheet] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const fetchBusinesses = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const data = await api.businesses.list();
      setBusinesses(data);
    } catch (err) {
      setLoadError(getErrorMessage(err, "No se pudieron cargar los negocios."));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchBusinesses();
  }, [fetchBusinesses]);

  const detectLocation = useCallback(async (askPermission = true) => {
    setIsLocating(true);
    try {
      let permission = await Location.getForegroundPermissionsAsync();
      if (permission.status !== "granted" && askPermission) {
        permission = await Location.requestForegroundPermissionsAsync();
      }
         setCanAskLocationAgain(permission.canAskAgain);
      if (permission.status !== "granted") {
        if (askPermission) setShowLocationSheet(true);
        return;
      }
      const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const geo = await Location.reverseGeocodeAsync({ latitude: position.coords.latitude, longitude: position.coords.longitude });
      const first = geo[0];
      const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
      setDeviceLocation({
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
        country: getCountryDisplayName(first?.isoCountryCode) || first?.country || "",
        region: first?.region || first?.subregion || "",
        city: first?.city || first?.district || "",
        timezone,
      });
    } catch (err: unknown) {
      notify("Ubicación", getErrorMessage(err, "No se pudo obtener la ubicación."), "error");
    } finally {
      setIsLocating(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      const permission = await Location.getForegroundPermissionsAsync();
      if (!active) return;
         setCanAskLocationAgain(permission.canAskAgain);
      if (permission.status === "granted") {
        detectLocation(false);
      } else if (permission.status === "undetermined") {
        setShowLocationSheet(true);
      }
    })();
    return () => {
      active = false;
    };
  }, [detectLocation]);

  const filteredBusinesses = useMemo(() => {
    if (!searchTerm.trim()) return businesses;
    const q = searchTerm.toLowerCase();
    return businesses.filter(
      (b) => b.name.toLowerCase().includes(q) || (b.category || "").toLowerCase().includes(q),
    );
  }, [businesses, searchTerm]);

  const sections = useMemo(() => {
    const map = new Map<string, BusinessRecord[]>();
    filteredBusinesses.forEach((business) => {
      const key = (business.category || "").trim() || "Otros";
      const list = map.get(key);
      if (list) list.push(business);
      else map.set(key, [business]);
    });
    return Array.from(map, ([title, items]) => ({ title, items }));
  }, [filteredBusinesses]);

  const locationLabel = deviceLocation
    ? `${deviceLocation.region ? `${deviceLocation.region}, ` : ""}${deviceLocation.country || "Detectada"}`
    : isLocating
      ? "Detectando…"
      : "Sin ubicación";

  return (
    <>
      <View style={styles.searchCard}>
        <View style={styles.searchRow}>
          <Ionicons name="search" size={17} color={palette.muted} />
          <TextInput
            style={styles.searchInput}
            value={searchTerm}
            onChangeText={setSearchTerm}
            placeholder="Buscar negocio o servicio"
            placeholderTextColor={palette.muted}
            autoCorrect={false}
          />
          {!!searchTerm && (
            <Pressable onPress={() => setSearchTerm("")} hitSlop={8} accessibilityLabel="Limpiar búsqueda">
              <Ionicons name="close-circle" size={17} color={palette.chevron} />
            </Pressable>
          )}
        </View>

        <View style={styles.separator} />

        <View style={styles.locationRow}>
          <View style={{ flex: 1, gap: 1 }}>
            <Text style={styles.locationTitle}>Ubicación</Text>
            <Text style={styles.locationValue}>{locationLabel}</Text>
          </View>
          <Pressable
            onPress={() => (deviceLocation ? detectLocation(true) : setShowLocationSheet(true))}
            disabled={isLocating}
            hitSlop={8}
          >
            <Text style={styles.locationAction}>
              {isLocating ? "Buscando…" : deviceLocation ? "Actualizar" : "Permitir"}
            </Text>
          </Pressable>
        </View>
      </View>

      <View>
        {isLoading && (
          <View style={styles.stateRow}>
            <ActivityIndicator color={palette.accent} />
          </View>
        )}

        {!!loadError && (
          <View style={[styles.stateRow, { flexDirection: "row", gap: 8 }]}>
            <Text style={sharedStyles.errorText}>{loadError}</Text>
            <Pressable onPress={fetchBusinesses} hitSlop={6}>
              <Text style={styles.retryText}>Reintentar</Text>
            </Pressable>
          </View>
        )}

        {!isLoading && !loadError && sections.map((section) => (
          <View key={section.title} style={styles.section}>
            <Text style={styles.sectionHeader}>{section.title}</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.carousel}
            >
              {section.items.map((business) => (
                <Pressable
                  key={business.id}
                  style={styles.card}
                  onPress={() => onBookBusiness(business)}
                  accessibilityLabel={`Reservar en ${business.name}`}
                >
                  {business.logoUrl ? (
                    <Image source={{ uri: business.logoUrl }} style={styles.cardLogo} />
                  ) : (
                    <View style={[styles.cardLogo, styles.cardLogoFallback]}>
                      <Text style={styles.cardLogoText}>
                        {initialsFromName(business.name)}
                      </Text>
                    </View>
                  )}
                  <View style={styles.cardInfo}>
                    <Text style={styles.cardName} numberOfLines={1}>{business.name}</Text>
                    <Text style={styles.cardCategory} numberOfLines={1}>
                      {business.category || "Sin categoría"}
                    </Text>
                  </View>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        ))}

        {!filteredBusinesses.length && !isLoading && !loadError && (
          <Text style={styles.empty}>No se encontraron negocios.</Text>
        )}
      </View>

      {showLocationSheet && (
        <LocationPermissionSheet
          canAskAgain={canAskLocationAgain}
          onAllow={() => {
            setShowLocationSheet(false);
            detectLocation(true);
          }}
          onClose={() => setShowLocationSheet(false)}
          onOpenSettings={() => {
            setShowLocationSheet(false);
            Linking.openSettings();
          }}
        />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  searchCard: {
    backgroundColor: palette.card,
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: 12,
    overflow: "hidden",
  },
  searchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    minHeight: 44,
  },
  searchInput: { flex: 1, fontSize: 15, color: palette.text, paddingVertical: 8 },
  separator: { height: 1, backgroundColor: palette.separator, marginLeft: 12 },
  locationRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  locationTitle: { fontSize: 12, color: palette.muted },
  locationValue: { fontSize: 15, color: palette.text },
  locationAction: { fontSize: 14, color: palette.accentLink, fontWeight: "500" },
  sectionHeader: {
    fontSize: 12,
    fontWeight: "600",
    letterSpacing: 0.3,
    color: palette.muted,
    textTransform: "uppercase",
    marginLeft: 4,
    marginBottom: 8,
  },
  section: { marginBottom: 18 },
  carousel: { gap: 12, paddingVertical: 2, paddingRight: 4 },
  card: {
    width: 152,
    height: 152,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: palette.border,
    backgroundColor: palette.card,
    alignItems: "center",
    justifyContent: "center",
    padding: 12,
    gap: 10,
  },
  cardLogo: {
    width: 72,
    height: 72,
    borderRadius: 20,
    backgroundColor: palette.fill,
  },
  cardLogoFallback: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: palette.accentSoft,
  },
  cardLogoText: { fontSize: 24, fontWeight: "700", color: palette.accentLink },
  cardInfo: { alignItems: "center", gap: 2, alignSelf: "stretch" },
  cardName: { fontSize: 14, fontWeight: "700", color: palette.text, textAlign: "center" },
  cardCategory: { fontSize: 11, color: palette.muted, textAlign: "center" },
  stateRow: { padding: 14 },
  retryText: { fontSize: 13, color: palette.accentLink, fontWeight: "500" },
  empty: { padding: 14, fontSize: 14, color: palette.muted },
});
