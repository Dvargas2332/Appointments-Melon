import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useAuth } from "../context/AuthContext";
import { api, BusinessRecord } from "../api/client";
import { sharedStyles, palette } from "../styles/theme";
import { deviceCurrency, getErrorMessage, initialsFromName, resolveTimezone } from "../utils";
import { BusinessAgenda } from "./business/BusinessAgenda";
import { BusinessServices } from "./business/BusinessServices";
import { BusinessSchedule } from "./business/BusinessSchedule";
import { BusinessProfileSheet } from "./business/BusinessProfileSheet";

type Tab = "agenda" | "services" | "schedule";

const TABS: { key: Tab; label: string }[] = [
  { key: "agenda", label: "Agenda" },
  { key: "services", label: "Servicios" },
  { key: "schedule", label: "Horario" },
];

export function BusinessScreen({ editProfileRequest }: { editProfileRequest?: number }) {
  const { token } = useAuth();
  const [business, setBusiness] = useState<BusinessRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("agenda");
  const [showProfile, setShowProfile] = useState(false);

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const list = await api.businesses.mine(token);
      setBusiness(list[0] ?? null);
    } catch (err) {
      setError(getErrorMessage(err, "No se pudo cargar tu negocio."));
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (editProfileRequest && editProfileRequest > 0) {
      setShowProfile(true);
    }
  }, [editProfileRequest]);

  if (!token) return null;

  if (loading) {
    return (
      <View style={[sharedStyles.card, styles.centered]}>
        <ActivityIndicator color={palette.accent} />
        <Text style={sharedStyles.label}>Cargando tu negocio…</Text>
      </View>
    );
  }

  if (error) {
    return (
      <View style={sharedStyles.card}>
        <Text style={sharedStyles.sectionTitle}>No se pudo cargar el panel</Text>
        <Text style={sharedStyles.errorText}>{error}</Text>
        <Pressable style={sharedStyles.primaryButton} onPress={load}>
          <Text style={sharedStyles.primaryButtonText}>Reintentar</Text>
        </Pressable>
      </View>
    );
  }

  if (!business) {
    return (
      <CreateBusinessCard
        token={token}
        onCreated={(created) => {
          setBusiness(created);
          setTab("services");
        }}
      />
    );
  }

  return (
    <View style={{ gap: 16 }}>
      <View style={sharedStyles.card}>
        <View style={styles.businessHeader}>
          {business.logoUrl ? (
            <Image source={{ uri: business.logoUrl }} style={styles.businessLogo} />
          ) : (
            <View style={[styles.businessLogo, styles.businessLogoFallback]}>
              <Text style={styles.businessLogoInitials}>{initialsFromName(business.name)}</Text>
            </View>
          )}
          <View style={{ flex: 1 }}>
            <Text style={styles.businessName} numberOfLines={1}>{business.name}</Text>
            <Text style={sharedStyles.hint} numberOfLines={1}>
              {[business.category, business.address, business.timezone].filter(Boolean).join(" · ")}
            </Text>
          </View>
        </View>

        <View style={sharedStyles.tabRow}>
          {TABS.map((item) => {
            const active = tab === item.key;
            return (
              <Pressable
                key={item.key}
                style={[sharedStyles.tabButton, active && sharedStyles.tabButtonActive]}
                onPress={() => setTab(item.key)}
              >
                <Text style={[sharedStyles.tabText, active && sharedStyles.tabTextActive]}>
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {tab === "agenda" && <BusinessAgenda business={business} token={token} />}
      {tab === "services" && <BusinessServices business={business} token={token} />}
      {tab === "schedule" && <BusinessSchedule business={business} token={token} />}

      {showProfile && (
        <BusinessProfileSheet
          business={business}
          token={token}
          onClose={() => setShowProfile(false)}
          onSaved={(updated) => {
            setBusiness(updated);
            setShowProfile(false);
          }}
        />
      )}
    </View>
  );
}

type CreateProps = {
  token: string;
  onCreated: (business: BusinessRecord) => void;
};

function CreateBusinessCard({ token, onCreated }: CreateProps) {
  const [name, setName] = useState("");
  const [category, setCategory] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    if (!name.trim()) {
      setError("Escribe el nombre del negocio.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const created = await api.businesses.create(token, {
        name: name.trim(),
        category: category.trim() || "Servicios",
        timezone: resolveTimezone(),
        currency: deviceCurrency(),
      });
      onCreated(created);
    } catch (err) {
      setError(getErrorMessage(err, "No se pudo crear el negocio."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={sharedStyles.card}>
      <Text style={sharedStyles.sectionTitle}>Crea tu negocio</Text>
      <Text style={sharedStyles.hint}>
        Con el negocio creado podrás publicar servicios, definir tus días y horas de trabajo y recibir reservas.
      </Text>

      <Text style={sharedStyles.fieldLabel}>Nombre del negocio</Text>
      <TextInput
        style={sharedStyles.input}
        value={name}
        onChangeText={(value) => { setName(value); setError(null); }}
        placeholder="Ej. Estudio Aurora, Clínica del Norte"
        autoComplete="off"
      />

      <Text style={sharedStyles.fieldLabel}>Tipo de negocio</Text>
      <TextInput
        style={sharedStyles.input}
        value={category}
        onChangeText={setCategory}
        placeholder="Ej. peluquería, spa, consultorio"
        autoComplete="off"
      />

      {!!error && <Text style={sharedStyles.errorText}>{error}</Text>}

      <Pressable style={[sharedStyles.primaryButton, saving && styles.disabled]} onPress={submit} disabled={saving}>
        {saving ? (
          <ActivityIndicator color="#fff" size="small" />
        ) : (
          <Text style={sharedStyles.primaryButtonText}>Crear negocio</Text>
        )}
      </Pressable>

      <Text style={sharedStyles.hint}>
        Después de crearlo, el siguiente paso es agregar al menos un servicio para que tus clientes puedan reservar.
      </Text>
      <Text style={sharedStyles.hint}>
        Moneda sugerida para tu país: {deviceCurrency()}. Podrás cambiarla en «Editar».
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  centered: { alignItems: "center", gap: 8 },
  businessName: { fontSize: 20, fontWeight: "600", color: palette.text, letterSpacing: -0.3 },
  businessHeader: { flexDirection: "row", alignItems: "center", gap: 12 },
  businessLogo: { width: 48, height: 48, borderRadius: 12, backgroundColor: palette.fill },
  businessLogoFallback: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: palette.accentSoft,
  },
  businessLogoInitials: { fontSize: 16, fontWeight: "600", color: palette.accentLink },
  disabled: { opacity: 0.6 },
});
