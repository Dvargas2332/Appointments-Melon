import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { api, BusinessRecord, Service } from "../../api/client";
import { sharedStyles, palette } from "../../styles/theme";
import { formatMoney, getErrorMessage, notify } from "../../utils";

type Props = {
  business: BusinessRecord;
  token: string;
};

type Draft = {
  id?: string;
  name: string;
  duration: string;
  price: string;
  isActive: boolean;
};

const EMPTY_DRAFT: Draft = { name: "", duration: "45", price: "0", isActive: true };
const DURATION_OPTIONS = [15, 30, 45, 60, 90, 120];

export function BusinessServices({ business, token }: Props) {
  const [services, setServices] = useState<Service[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  const [draftError, setDraftError] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setServices(await api.businesses.services(business.id, true));
    } catch (err) {
      setError(getErrorMessage(err, "No se pudieron cargar los servicios."));
    } finally {
      setLoading(false);
    }
  }, [business.id]);

  useEffect(() => {
    load();
  }, [load]);

  const openCreate = () => {
    setDraftError(null);
    setDraft({ ...EMPTY_DRAFT });
  };

  const openEdit = (service: Service) => {
    setDraftError(null);
    setDraft({
      id: service.id,
      name: service.name,
      duration: String(service.durationMin),
      price: String(service.price),
      isActive: service.isActive,
    });
  };

  const save = async () => {
    if (!draft) return;
    const durationMin = Number.parseInt(draft.duration, 10);
    const price = Number.parseInt(draft.price, 10);

    if (!draft.name.trim()) {
      setDraftError("Escribe el nombre del servicio.");
      return;
    }
    if (!Number.isFinite(durationMin) || durationMin < 5 || durationMin > 480) {
      setDraftError("La duración debe estar entre 5 y 480 minutos.");
      return;
    }
    if (!Number.isFinite(price) || price < 0) {
      setDraftError("El precio no puede ser negativo.");
      return;
    }

    setSaving(true);
    setDraftError(null);
    try {
      if (draft.id) {
        await api.businesses.updateService(token, business.id, draft.id, {
          name: draft.name.trim(),
          durationMin,
          price,
          isActive: draft.isActive,
        });
      } else {
        await api.businesses.createService(token, business.id, {
          name: draft.name.trim(),
          durationMin,
          price,
          isActive: true,
        });
      }
      setDraft(null);
      await load();
    } catch (err) {
      setDraftError(getErrorMessage(err, "No se pudo guardar el servicio."));
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (service: Service) => {
    setTogglingId(service.id);
    try {
      const updated = await api.businesses.updateService(token, business.id, service.id, {
        isActive: !service.isActive,
      });
      setServices((current) => current.map((item) => (item.id === updated.id ? updated : item)));
    } catch (err) {
      notify("No se pudo actualizar", getErrorMessage(err, "Intenta de nuevo."), "error");
    } finally {
      setTogglingId(null);
    }
  };

  return (
    <View style={sharedStyles.card}>
      <View style={sharedStyles.rowBetween}>
        <View style={{ flex: 1, paddingRight: 8 }}>
          <Text style={sharedStyles.sectionTitle}>Servicios</Text>
          <Text style={sharedStyles.hint}>
            Lo que el cliente puede reservar y cuánto dura.
          </Text>
        </View>
        <Pressable style={styles.addButton} onPress={openCreate}>
          <Ionicons name="add" size={18} color="#fff" />
          <Text style={styles.addButtonText}>Agregar</Text>
        </Pressable>
      </View>

      {loading && <ActivityIndicator color={palette.accent} />}

      {!loading && error && (
        <View style={styles.errorBox}>
          <Text style={sharedStyles.errorText}>{error}</Text>
          <Pressable onPress={load} style={styles.retryButton}>
            <Text style={styles.retryText}>Reintentar</Text>
          </Pressable>
        </View>
      )}

      {!loading && !error && services.length === 0 && (
        <Text style={sharedStyles.label}>
          Aún no hay servicios. Agrega el primero para que tus clientes puedan reservar.
        </Text>
      )}

      {services.map((service) => (
        <View key={service.id} style={[styles.serviceRow, !service.isActive && styles.serviceRowInactive]}>
          <Pressable
            style={[styles.toggle, service.isActive && styles.toggleOn]}
            onPress={() => toggleActive(service)}
            disabled={togglingId === service.id}
          >
            {togglingId === service.id ? (
              <ActivityIndicator size="small" color={service.isActive ? "#fff" : palette.muted} />
            ) : (
              <View style={[styles.toggleKnob, service.isActive && styles.toggleKnobOn]} />
            )}
          </Pressable>

          <Pressable style={{ flex: 1 }} onPress={() => openEdit(service)}>
            <Text style={[styles.serviceName, !service.isActive && styles.mutedText]} numberOfLines={1}>
              {service.name}
            </Text>
            <Text style={sharedStyles.hint}>
              {service.durationMin} min · {formatMoney(service.price, business.currency)}
              {!service.isActive ? " · Oculto para clientes" : ""}
            </Text>
          </Pressable>

          <Pressable onPress={() => openEdit(service)} hitSlop={8} style={styles.editIcon}>
            <Ionicons name="create-outline" size={18} color={palette.muted} />
          </Pressable>
        </View>
      ))}

      <Text style={sharedStyles.hint}>
        Al desactivar un servicio deja de aparecer en la reserva, pero sus citas anteriores se conservan.
      </Text>

      <Modal visible={!!draft} transparent animationType="fade" onRequestClose={() => setDraft(null)}>
        <View style={sharedStyles.modalOverlay}>
          <Pressable style={StyleSheet.absoluteFillObject} onPress={() => setDraft(null)} />
          <View style={styles.sheet}>
            <View style={[sharedStyles.sheetHeader, styles.sheetHeaderBorder]}>
              <Text style={sharedStyles.sheetTitle}>
                {draft?.id ? "Editar servicio" : "Nuevo servicio"}
              </Text>
              <Pressable onPress={() => setDraft(null)} hitSlop={10}>
                <Ionicons name="close" size={20} color={palette.text} />
              </Pressable>
            </View>

            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 2 }}>
              <Text style={sharedStyles.fieldLabel}>Nombre</Text>
              <TextInput
                style={sharedStyles.input}
                value={draft?.name ?? ""}
                onChangeText={(value) => setDraft((current) => (current ? { ...current, name: value } : current))}
                placeholder="Ej. Corte de cabello, consulta, masaje"
                autoComplete="off"
              />

              <Text style={sharedStyles.fieldLabel}>Duración (minutos)</Text>
              <View style={styles.chipRow}>
                {DURATION_OPTIONS.map((minutes) => {
                  const active = draft?.duration === String(minutes);
                  return (
                    <Pressable
                      key={minutes}
                      style={[styles.chip, active && styles.chipActive]}
                      onPress={() =>
                        setDraft((current) => (current ? { ...current, duration: String(minutes) } : current))
                      }
                    >
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>{minutes}</Text>
                    </Pressable>
                  );
                })}
              </View>
              <TextInput
                style={sharedStyles.input}
                value={draft?.duration ?? ""}
                onChangeText={(value) =>
                  setDraft((current) => (current ? { ...current, duration: value.replace(/[^0-9]/g, "") } : current))
                }
                keyboardType="number-pad"
                placeholder="45"
                maxLength={3}
              />

              <Text style={sharedStyles.fieldLabel}>Precio ({business.currency})</Text>
              <TextInput
                style={sharedStyles.input}
                value={draft?.price ?? ""}
                onChangeText={(value) =>
                  setDraft((current) => (current ? { ...current, price: value.replace(/[^0-9]/g, "") } : current))
                }
                keyboardType="number-pad"
                placeholder="0"
                maxLength={7}
              />

              {draft?.id && (
                <Pressable
                  style={styles.activeRow}
                  onPress={() => setDraft((current) => (current ? { ...current, isActive: !current.isActive } : current))}
                >
                  <Ionicons
                    name={draft.isActive ? "checkbox" : "square-outline"}
                    size={20}
                    color={draft.isActive ? palette.accent : palette.muted}
                  />
                  <Text style={styles.activeLabel}>Visible para clientes</Text>
                </Pressable>
              )}

              {!!draftError && <Text style={sharedStyles.errorText}>{draftError}</Text>}
            </ScrollView>

            <Pressable
              style={[sharedStyles.saveButton, saving && styles.disabled]}
              onPress={save}
              disabled={saving}
            >
              {saving ? (
                <ActivityIndicator color="#fff" size="small" />
              ) : (
                <Text style={sharedStyles.saveButtonText}>
                  {draft?.id ? "Guardar cambios" : "Crear servicio"}
                </Text>
              )}
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  addButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    paddingVertical: 4,
  },
  addButtonText: { color: palette.accentLink, fontSize: 14, fontWeight: "500" },
  serviceRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: palette.border,
  },
  serviceRowInactive: { opacity: 0.6 },
  toggle: {
    width: 46,
    height: 28,
    borderRadius: 14,
    backgroundColor: palette.border,
    padding: 3,
    justifyContent: "center",
  },
  toggleOn: { backgroundColor: palette.accentPastel },
  toggleKnob: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: "#fff",
    alignSelf: "flex-start",
  },
  toggleKnobOn: { alignSelf: "flex-end" },
  serviceName: { fontSize: 14, fontWeight: "700", color: palette.text },
  mutedText: { color: palette.muted },
  editIcon: { padding: 4 },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginBottom: 6 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: palette.border,
    backgroundColor: palette.card,
  },
  chipActive: { backgroundColor: palette.accentLight, borderColor: palette.accentLight },
  chipText: { fontSize: 12, fontWeight: "600", color: palette.text },
  chipTextActive: { color: palette.accentInk },
  sheet: {
    width: "92%",
    maxWidth: 460,
    maxHeight: "88%",
    backgroundColor: palette.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: palette.border,
    padding: 20,
    gap: 10,
  },
  sheetHeaderBorder: {
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: palette.border,
    marginBottom: 4,
  },
  activeRow: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 10 },
  activeLabel: { fontSize: 13, color: palette.text },
  errorBox: {
    borderWidth: 1,
    borderColor: "#fde8e8",
    backgroundColor: "#fff5f5",
    borderRadius: 10,
    padding: 10,
    gap: 6,
  },
  retryButton: { alignSelf: "flex-start" },
  retryText: { fontSize: 12, fontWeight: "600", color: palette.accentLink },
  disabled: { opacity: 0.6 },
});
