import React, { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { DateTime } from "luxon";
import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { api, BusinessRecord } from "../../api/client";
import { sharedStyles, palette } from "../../styles/theme";
import {
  CURRENCY_OPTIONS,
  currencyLabel,
  defaultTimezones,
  getErrorMessage,
  initialsFromName,
  notify,
} from "../../utils";

type Props = {
  business: BusinessRecord;
  token: string;
  onClose: () => void;
  onSaved: (business: BusinessRecord) => void;
};

type SelectFieldProps = {
  label: string;
  value: string;
  display?: string;
  options: { value: string; label: string }[];
  open: boolean;
  onToggle: () => void;
  onSelect: (value: string) => void;
  hint?: string;
};

const MAX_IMAGE_BYTES = 180_000;
const MAX_IMAGE_DATA_URI_LENGTH = 250_000;
const ALLOWED_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const nullable = (value: string) => (value.trim() ? value.trim() : null);

function isImageDataUriWithinLimits(value: string) {
  const match = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(value);
  if (!match || value.length > MAX_IMAGE_DATA_URI_LENGTH) return false;
  return Math.floor(match[2].length * 3 / 4) <= MAX_IMAGE_BYTES;
}

function SelectField({ label, value, display, options, open, onToggle, onSelect, hint }: SelectFieldProps) {
  return (
    <View>
      <Text style={sharedStyles.fieldLabel}>{label}</Text>
      <Pressable style={[sharedStyles.input, sharedStyles.selectInput]} onPress={onToggle}>
        <Text style={sharedStyles.selectInputText} numberOfLines={1}>{display ?? value}</Text>
        <Ionicons name={open ? "chevron-up" : "chevron-down"} size={18} color={palette.muted} />
      </Pressable>
      {open && (
        <View style={styles.optionList}>
          <ScrollView nestedScrollEnabled style={styles.optionScroll}>
            {options.map((option) => {
              const active = option.value === value;
              return (
                <Pressable
                  key={option.value}
                  style={[styles.optionRow, active && styles.optionRowActive]}
                  onPress={() => onSelect(option.value)}
                >
                  <Text style={[styles.optionText, active && styles.optionTextActive]}>
                    {option.label}
                  </Text>
                  {active && <Ionicons name="checkmark" size={16} color={palette.accentLink} />}
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      )}
      {!!hint && <Text style={sharedStyles.hint}>{hint}</Text>}
    </View>
  );
}

export function BusinessProfileSheet({ business, token, onClose, onSaved }: Props) {
  const [name, setName] = useState(business.name ?? "");
  const [category, setCategory] = useState(business.category ?? "");
  const [phone, setPhone] = useState(business.phone ?? "");
  const [address, setAddress] = useState(business.address ?? "");
  const [country, setCountry] = useState(business.country ?? "");
  const [region, setRegion] = useState(business.region ?? "");
  const [timezone, setTimezone] = useState(business.timezone || "UTC");
  const [currency, setCurrency] = useState(business.currency || "JPY");
  const [logoUrl, setLogoUrl] = useState<string | null>(business.logoUrl ?? null);
  const [openSelect, setOpenSelect] = useState<"timezone" | "currency" | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const timezoneOptions = useMemo(() => {
    const set = new Set([timezone, ...defaultTimezones]);
    return Array.from(set)
      .filter(Boolean)
      .map((value) => ({ value, label: value }));
  }, [timezone]);

  const pickLogo = async () => {
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        notify("Permiso requerido", "Permite el acceso a tus fotos para elegir el logo.", "info");
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.4,
        base64: true,
      });
      if (result.canceled || !result.assets?.[0]?.base64) return;
      const asset = result.assets[0];
      const mimeType = (asset.mimeType || "image/jpeg").toLowerCase();
      if (!ALLOWED_IMAGE_TYPES.has(mimeType)) {
        notify("Formato no admitido", "Elige una imagen JPEG, PNG o WebP.", "error");
        return;
      }
      const dataUri = `data:${mimeType};base64,${asset.base64}`;
      if (!isImageDataUriWithinLimits(dataUri)) {
        notify("Imagen demasiado grande", "El logo no puede superar 180 KB. Elige una imagen más pequeña.", "error");
        return;
      }
      setLogoUrl(dataUri);
      setError(null);
    } catch (err) {
      notify("No se pudo abrir la galería", getErrorMessage(err, "Intenta de nuevo."), "error");
    }
  };

  const save = async () => {
    if (!name.trim()) {
      setError("El nombre del negocio no puede quedar vacío.");
      return;
    }
    if (!DateTime.now().setZone(timezone).isValid) {
      setError("La zona horaria no es válida.");
      return;
    }
    if (logoUrl?.startsWith("data:") && !isImageDataUriWithinLimits(logoUrl)) {
      setError("El logo no puede superar 180 KB.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const updated = await api.businesses.update(token, business.id, {
        name: name.trim(),
        category: category.trim() || business.category,
        phone: nullable(phone),
        address: nullable(address),
        country: nullable(country),
        region: nullable(region),
        logoUrl,
        timezone,
        currency,
      });
      onSaved({ ...business, ...updated });
    } catch (err) {
      setError(getErrorMessage(err, "No se pudo guardar el negocio."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={sharedStyles.modalOverlay}>
        <Pressable style={StyleSheet.absoluteFillObject} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>Datos del negocio</Text>
              <Text style={styles.subtitle}>Cómo te ven tus clientes y cómo se calculan tus horarios.</Text>
            </View>
            <Pressable onPress={onClose} hitSlop={10} accessibilityLabel="Cerrar">
              <Ionicons name="close" size={20} color={palette.text} />
            </Pressable>
          </View>

          <ScrollView
            style={styles.scroll}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.content}
          >
            <View style={styles.logoRow}>
              {logoUrl ? (
                <Image source={{ uri: logoUrl }} style={styles.logoPreview} />
              ) : (
                <View style={[styles.logoPreview, styles.logoFallback]}>
                  <Text style={styles.logoInitials}>{initialsFromName(name || business.name)}</Text>
                </View>
              )}
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={styles.logoTitle}>Logo del negocio</Text>
                <Text style={sharedStyles.hint}>JPEG, PNG o WebP de hasta 180 KB.</Text>
                <View style={styles.logoActions}>
                  <Pressable onPress={pickLogo} hitSlop={6}>
                    <Text style={styles.logoAction}>{logoUrl ? "Cambiar foto" : "Elegir foto"}</Text>
                  </Pressable>
                  {!!logoUrl && (
                    <Pressable onPress={() => setLogoUrl(null)} hitSlop={6}>
                      <Text style={styles.logoRemove}>Quitar</Text>
                    </Pressable>
                  )}
                </View>
              </View>
            </View>

            <Text style={styles.sectionLabel}>NEGOCIO</Text>
            <Text style={sharedStyles.fieldLabel}>Nombre</Text>
            <TextInput
              style={sharedStyles.input}
              value={name}
              onChangeText={(value) => { setName(value); setError(null); }}
              autoComplete="organization"
              maxLength={160}
            />

            <View style={styles.pairRow}>
              <View style={styles.pairItem}>
                <Text style={sharedStyles.fieldLabel}>Tipo de negocio</Text>
                <TextInput
                  style={sharedStyles.input}
                  value={category}
                  onChangeText={setCategory}
                  placeholder="Peluquería, spa, consultorio"
                  autoComplete="off"
                  maxLength={100}
                />
              </View>
              <View style={styles.pairItem}>
                <Text style={sharedStyles.fieldLabel}>Teléfono</Text>
                <TextInput
                  style={sharedStyles.input}
                  value={phone}
                  onChangeText={setPhone}
                  placeholder="+506 8888 8888"
                  keyboardType="phone-pad"
                  autoComplete="off"
                  maxLength={32}
                />
              </View>
            </View>

            <Text style={styles.sectionLabel}>UBICACIÓN</Text>
            <Text style={sharedStyles.fieldLabel}>Dirección</Text>
            <TextInput
              style={sharedStyles.input}
              value={address}
              onChangeText={setAddress}
              placeholder="Calle, número, referencia"
              autoComplete="off"
              maxLength={300}
            />

            <View style={styles.pairRow}>
              <View style={styles.pairItem}>
                <Text style={sharedStyles.fieldLabel}>País</Text>
                <TextInput
                  style={sharedStyles.input}
                  value={country}
                  onChangeText={setCountry}
                  autoComplete="off"
                  maxLength={100}
                />
              </View>
              <View style={styles.pairItem}>
                <Text style={sharedStyles.fieldLabel}>Región</Text>
                <TextInput
                  style={sharedStyles.input}
                  value={region}
                  onChangeText={setRegion}
                  autoComplete="off"
                  maxLength={100}
                />
              </View>
            </View>

            <Text style={styles.sectionLabel}>OPERACIÓN</Text>
            <SelectField
              label="Zona horaria"
              value={timezone}
              options={timezoneOptions}
              open={openSelect === "timezone"}
              onToggle={() => setOpenSelect((current) => (current === "timezone" ? null : "timezone"))}
              onSelect={(value) => {
                setTimezone(value);
                setOpenSelect(null);
              }}
              hint="Define los horarios que verán tus clientes."
            />

            <SelectField
              label="Moneda"
              value={currency}
              display={currencyLabel(currency)}
              options={CURRENCY_OPTIONS.map((option) => ({
                value: option.code,
                label: option.label,
              }))}
              open={openSelect === "currency"}
              onToggle={() => setOpenSelect((current) => (current === "currency" ? null : "currency"))}
              onSelect={(value) => {
                setCurrency(value);
                setOpenSelect(null);
              }}
              hint="Los precios de tus servicios se muestran en esta moneda."
            />

            {!!error && <Text style={sharedStyles.errorText}>{error}</Text>}
          </ScrollView>

          <View style={styles.footer}>
            <Pressable
              style={[sharedStyles.saveButton, saving && styles.disabled]}
              onPress={save}
              disabled={saving}
            >
              {saving ? (
                <ActivityIndicator color="#fff" size="small" />
              ) : (
                <Text style={sharedStyles.saveButtonText}>Guardar cambios</Text>
              )}
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  sheet: {
    width: "92%",
    maxWidth: 500,
    maxHeight: "90%",
    backgroundColor: palette.card,
    borderRadius: 14,
    paddingHorizontal: 24,
    paddingTop: 4,
    paddingBottom: 20,
    borderWidth: 1,
    borderColor: palette.border,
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
  content: { paddingTop: 4, paddingBottom: 4 },
  logoRow: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: 14 },
  logoPreview: { width: 64, height: 64, borderRadius: 16, backgroundColor: palette.fill },
  logoFallback: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: palette.accentSoft,
  },
  logoInitials: { fontSize: 20, fontWeight: "600", color: palette.accentLink },
  logoTitle: { fontSize: 14, fontWeight: "600", color: palette.text },
  logoActions: { flexDirection: "row", gap: 14, marginTop: 2 },
  logoAction: { fontSize: 13, fontWeight: "500", color: palette.accentLink },
  logoRemove: { fontSize: 13, fontWeight: "500", color: palette.muted },
  sectionLabel: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.8,
    color: palette.muted,
    marginTop: 16,
    marginBottom: 2,
  },
  pairRow: { flexDirection: "row", gap: 12 },
  pairItem: { flex: 1 },
  optionList: {
    marginTop: 6,
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: 10,
    overflow: "hidden",
    backgroundColor: palette.card,
  },
  optionScroll: { maxHeight: 176 },
  optionRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: palette.border,
  },
  optionRowActive: { backgroundColor: palette.accentSoft },
  optionText: { fontSize: 13, color: palette.text },
  optionTextActive: { color: palette.accentLink, fontWeight: "600" },
  footer: {
    paddingTop: 12,
    marginTop: 4,
    borderTopWidth: 1,
    borderTopColor: palette.border,
    alignItems: "flex-end",
  },
  disabled: { opacity: 0.6 },
});
