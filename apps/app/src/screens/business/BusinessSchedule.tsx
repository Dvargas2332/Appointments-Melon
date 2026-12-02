import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { DateTime } from "luxon";
import { Ionicons } from "@expo/vector-icons";
import { api, AvailabilityException, BusinessRecord, RuleInput } from "../../api/client";
import { DatePickerModal } from "../../components/DatePickerModal";
import { sharedStyles, palette } from "../../styles/theme";
import { buildMonthGrid, dayLabel, getErrorMessage, isValidTime, notify } from "../../utils";

type Props = {
  business: BusinessRecord;
  token: string;
};

type Range = { start: string; end: string };
type WeekState = Record<number, Range[]>;

const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];
const DAY_NAMES: Record<number, string> = {
  0: "Domingo",
  1: "Lunes",
  2: "Martes",
  3: "Miércoles",
  4: "Jueves",
  5: "Viernes",
  6: "Sábado",
};

const defaultWeek = (): WeekState => {
  const week: WeekState = { 0: [], 1: [], 2: [], 3: [], 4: [], 5: [], 6: [] };
  [1, 2, 3, 4, 5].forEach((day) => {
    week[day] = [{ start: "09:00", end: "18:00" }];
  });
  return week;
};

export function BusinessSchedule({ business, token }: Props) {
  const zone = useMemo(
    () => (DateTime.now().setZone(business.timezone).isValid ? business.timezone : "UTC"),
    [business.timezone],
  );

  const [week, setWeek] = useState<WeekState>(defaultWeek);
  const [exceptions, setExceptions] = useState<AvailabilityException[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerMonth, setPickerMonth] = useState(() => DateTime.now().setZone(zone).startOf("month"));
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [rules, exceptionList] = await Promise.all([
        api.businesses.rules(business.id),
        api.businesses.exceptions(business.id),
      ]);

      if (rules.length) {
        const next: WeekState = { 0: [], 1: [], 2: [], 3: [], 4: [], 5: [], 6: [] };
        rules
          .slice()
          .sort((a, b) => a.startTime.localeCompare(b.startTime))
          .forEach((rule) => {
            next[rule.dayOfWeek] = [
              ...(next[rule.dayOfWeek] ?? []),
              { start: rule.startTime, end: rule.endTime },
            ];
          });
        setWeek(next);
      }
      setExceptions(exceptionList);
    } catch (err) {
      setError(getErrorMessage(err, "No se pudo cargar el horario."));
    } finally {
      setLoading(false);
    }
  }, [business.id]);

  useEffect(() => {
    load();
  }, [load]);

  const toggleDay = (day: number) => {
    setWeek((current) => ({
      ...current,
      [day]: current[day]?.length ? [] : [{ start: "09:00", end: "18:00" }],
    }));
    setSavedAt(null);
  };

  const addRange = (day: number) => {
    setWeek((current) => ({
      ...current,
      [day]: [...(current[day] ?? []), { start: "09:00", end: "18:00" }],
    }));
    setSavedAt(null);
  };

  const removeRange = (day: number, index: number) => {
    setWeek((current) => ({
      ...current,
      [day]: (current[day] ?? []).filter((_, position) => position !== index),
    }));
    setSavedAt(null);
  };

  const updateRange = (day: number, index: number, patch: Partial<Range>) => {
    setWeek((current) => ({
      ...current,
      [day]: (current[day] ?? []).map((range, position) =>
        position === index ? { ...range, ...patch } : range,
      ),
    }));
    setSavedAt(null);
  };

  const save = async () => {
    const flattened: RuleInput[] = [];
    for (const day of WEEK_ORDER) {
      for (const range of week[day] ?? []) {
        if (!isValidTime(range.start) || !isValidTime(range.end)) {
          setError(`${DAY_NAMES[day]}: usa el formato HH:MM (por ejemplo 09:00).`);
          return;
        }
        if (range.end <= range.start) {
          setError(`${DAY_NAMES[day]}: la hora de fin debe ser mayor que la de inicio.`);
          return;
        }
        flattened.push({ dayOfWeek: day, startTime: range.start, endTime: range.end });
      }
    }

    setSaving(true);
    setError(null);
    try {
      await api.businesses.setRules(token, business.id, flattened);
      setSavedAt(Date.now());
    } catch (err) {
      setError(getErrorMessage(err, "No se pudo guardar el horario."));
    } finally {
      setSaving(false);
    }
  };

  const addDayOff = async (iso: string) => {
    setPickerOpen(false);
    try {
      const created = await api.businesses.addException(token, business.id, { date: iso, isClosed: true });
      setExceptions((current) => [...current, created].sort((a, b) => a.date.localeCompare(b.date)));
    } catch (err) {
      notify("No se pudo marcar el día", getErrorMessage(err, "Intenta de nuevo."), "error");
    }
  };

  const deleteDayOff = async (exception: AvailabilityException) => {
    setDeletingId(exception.id);
    try {
      await api.businesses.deleteException(token, business.id, exception.id);
      setExceptions((current) => current.filter((item) => item.id !== exception.id));
    } catch (err) {
      notify("No se pudo quitar el día", getErrorMessage(err, "Intenta de nuevo."), "error");
    } finally {
      setDeletingId(null);
    }
  };

  const today = DateTime.now().setZone(zone).startOf("day");
  const upcomingExceptions = exceptions.filter((exception) => {
    const date = DateTime.fromISO(exception.date).setZone(zone).startOf("day");
    return date.isValid && date >= today;
  });

  const pickerDays = useMemo(() => buildMonthGrid(pickerMonth), [pickerMonth]);

  if (loading) {
    return (
      <View style={[sharedStyles.card, styles.centered]}>
        <ActivityIndicator color={palette.accent} />
      </View>
    );
  }

  return (
    <View style={{ gap: 16 }}>
      <View style={sharedStyles.card}>
        <Text style={sharedStyles.sectionTitle}>Días y horas de trabajo</Text>
        <Text style={sharedStyles.hint}>
          Los clientes solo podrán reservar dentro de estos bloques.
        </Text>

        {WEEK_ORDER.map((day) => {
          const ranges = week[day] ?? [];
          const enabled = ranges.length > 0;
          return (
            <View key={day} style={styles.dayRow}>
              <Pressable style={styles.dayToggle} onPress={() => toggleDay(day)}>
                <Ionicons
                  name={enabled ? "checkbox" : "square-outline"}
                  size={18}
                  color={enabled ? palette.accent : palette.muted}
                />
                <Text style={[styles.dayName, !enabled && styles.dayNameOff]}>
                  {DAY_NAMES[day]}
                </Text>
              </Pressable>

              <View style={styles.rangeColumn}>
                {enabled ? (
                  ranges.map((range, index) => (
                    <View key={`${day}-${index}`} style={styles.rangeRow}>
                      <TextInput
                        style={[sharedStyles.input, styles.timeInput]}
                        value={range.start}
                        onChangeText={(value) =>
                          updateRange(day, index, { start: value.replace(/[^0-9:]/g, "").slice(0, 5) })
                        }
                        placeholder="09:00"
                        keyboardType="numbers-and-punctuation"
                        maxLength={5}
                      />
                      <Text style={styles.rangeDash}>a</Text>
                      <TextInput
                        style={[sharedStyles.input, styles.timeInput]}
                        value={range.end}
                        onChangeText={(value) =>
                          updateRange(day, index, { end: value.replace(/[^0-9:]/g, "").slice(0, 5) })
                        }
                        placeholder="18:00"
                        keyboardType="numbers-and-punctuation"
                        maxLength={5}
                      />
                      <Pressable
                        onPress={() => removeRange(day, index)}
                        hitSlop={8}
                        style={styles.removeRange}
                        accessibilityLabel={`Quitar turno de ${DAY_NAMES[day]}`}
                      >
                        <Ionicons name="trash-outline" size={16} color={palette.muted} />
                      </Pressable>
                      {index === 0 && (
                        <Pressable onPress={() => addRange(day)} style={styles.addRangeButton}>
                          <Ionicons name="add" size={13} color={palette.accentLink} />
                          <Text style={styles.addRangeText}>Turno</Text>
                        </Pressable>
                      )}
                    </View>
                  ))
                ) : (
                  <Text style={styles.closedHint}>Cerrado</Text>
                )}
              </View>
            </View>
          );
        })}

        {!!error && <Text style={sharedStyles.errorText}>{error}</Text>}

        <Pressable
          style={[sharedStyles.saveButton, saving && styles.disabled]}
          onPress={save}
          disabled={saving}
        >
          {saving ? (
            <ActivityIndicator color="#fff" size="small" />
          ) : (
            <Text style={sharedStyles.saveButtonText}>Guardar horario</Text>
          )}
        </Pressable>

        {!!savedAt && (
          <View style={styles.savedRow}>
            <Ionicons name="checkmark-circle" size={16} color={palette.accentLink} />
            <Text style={styles.savedText}>Horario guardado.</Text>
          </View>
        )}
      </View>

      <View style={sharedStyles.card}>
        <Text style={sharedStyles.sectionTitle}>Días cerrados</Text>
        <Text style={sharedStyles.hint}>
          Vacaciones, feriados o cualquier día en que no atiendas.
        </Text>

        <Pressable style={styles.dayOffButton} onPress={() => setPickerOpen(true)}>
          <Ionicons name="calendar-outline" size={16} color={palette.accentLink} />
          <Text style={styles.dayOffButtonText}>Marcar un día cerrado</Text>
        </Pressable>

        {upcomingExceptions.length === 0 && (
          <Text style={sharedStyles.label}>No hay días cerrados próximos.</Text>
        )}

        {upcomingExceptions.map((exception) => {
          const date = DateTime.fromISO(exception.date).setZone(zone);
          return (
            <View key={exception.id} style={styles.exceptionRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.exceptionDate}>{dayLabel(date, true)}</Text>
                <Text style={sharedStyles.hint}>
                  {exception.isClosed
                    ? "Cerrado todo el día"
                    : `Horario especial ${exception.startTime ?? ""}–${exception.endTime ?? ""}`}
                </Text>
              </View>
              <Pressable
                onPress={() => deleteDayOff(exception)}
                hitSlop={8}
                disabled={deletingId === exception.id}
              >
                {deletingId === exception.id ? (
                  <ActivityIndicator size="small" color={palette.muted} />
                ) : (
                  <Ionicons name="close-circle-outline" size={20} color={palette.muted} />
                )}
              </Pressable>
            </View>
          );
        })}
      </View>

      <DatePickerModal
        visible={pickerOpen}
        onClose={() => setPickerOpen(false)}
        month={pickerMonth}
        onPrev={() => setPickerMonth((current) => current.minus({ months: 1 }))}
        onNext={() => setPickerMonth((current) => current.plus({ months: 1 }))}
        days={pickerDays}
        selectedIso={undefined}
        onSelect={addDayOff}
        disabledIso={(iso) => {
          const date = DateTime.fromISO(iso).startOf("day");
          return !date.isValid || date < today;
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  centered: { alignItems: "center", gap: 8 },
  dayRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 10,
    paddingVertical: 5,
    borderTopWidth: 1,
    borderTopColor: palette.border,
  },
  dayToggle: { flexDirection: "row", alignItems: "center", gap: 8, width: 112 },
  dayName: { fontSize: 13, fontWeight: "500", color: palette.text },
  dayNameOff: { color: palette.muted, fontWeight: "400" },
  rangeColumn: { flex: 1, gap: 5, minWidth: 220 },
  rangeRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  timeInput: {
    width: 82,
    minHeight: 40,
    paddingVertical: 6,
    paddingHorizontal: 8,
    textAlign: "center",
    fontSize: 14,
  },
  rangeDash: { fontSize: 11, color: palette.muted },
  removeRange: { padding: 3 },
  addRangeButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    paddingVertical: 3,
    paddingHorizontal: 4,
  },
  addRangeText: { fontSize: 11, fontWeight: "600", color: palette.accentLink },
  closedHint: { fontSize: 12, color: palette.muted },
  disabled: { opacity: 0.6 },
  savedRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  savedText: { fontSize: 12, color: palette.accentLink, fontWeight: "500" },
  dayOffButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 11,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: palette.accentLink,
    backgroundColor: palette.accentSoft,
  },
  dayOffButtonText: { fontSize: 13, fontWeight: "600", color: palette.accentLink },
  exceptionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: palette.border,
  },
  exceptionDate: { fontSize: 13, fontWeight: "700", color: palette.text },
});
