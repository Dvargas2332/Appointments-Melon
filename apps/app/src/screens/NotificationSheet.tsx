import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { DateTime } from "luxon";
import { api, NotificationRecord } from "../api/client";
import { sharedStyles, palette } from "../styles/theme";
import { getErrorMessage } from "../utils";

type Props = {
  token: string;
  onClose: () => void;
  onRead?: () => void;
};

const ICONS: Record<string, { name: keyof typeof Ionicons.glyphMap; color: string }> = {
  appointment_booked: { name: "calendar-outline", color: palette.accentLink },
  appointment_confirmed: { name: "checkmark-circle-outline", color: palette.success },
  appointment_cancelled: { name: "close-circle-outline", color: palette.danger },
};

export function NotificationSheet({ token, onClose, onRead }: Props) {
  const { width } = useWindowDimensions();
  const isWide = width >= 720;
  const [items, setItems] = useState<NotificationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.notifications.list(token);
      setItems(data);
      if (data.some((item) => !item.readAt)) {
        await api.notifications.markRead(token);
        onRead?.();
      }
    } catch (err) {
      setError(getErrorMessage(err, "No se pudieron cargar las notificaciones."));
    } finally {
      setLoading(false);
    }
  }, [token, onRead]);

  useEffect(() => {
    load();
  }, [load]);

  const formatWhen = (iso: string) => {
    const dt = DateTime.fromISO(iso).setLocale("es");
    return dt.isValid ? dt.toFormat("d LLL · HH:mm") : "";
  };

  return (
    <View style={[styles.overlay, isWide && styles.overlayWide]}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <View style={[styles.sheet, isWide && styles.sheetWide]}>
        {!isWide && <View style={styles.handle} />}

        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>Notificaciones</Text>
            <Text style={styles.subtitle}>Tus avisos de citas, en un solo lugar.</Text>
          </View>
          <Pressable onPress={onClose} hitSlop={10} accessibilityLabel="Cerrar">
            <Ionicons name="close" size={20} color={palette.text} />
          </Pressable>
        </View>

        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
          {loading && (
            <View style={styles.centered}>
              <ActivityIndicator color={palette.accent} />
            </View>
          )}

          {!loading && error && (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{error}</Text>
              <Pressable onPress={load} style={styles.retryButton}>
                <Text style={styles.retryText}>Reintentar</Text>
              </Pressable>
            </View>
          )}

          {!loading && !error && items.length === 0 && (
            <View style={styles.empty}>
              <View style={styles.emptyIcon}>
                <Ionicons name="notifications-outline" size={26} color={palette.accentLink} />
              </View>
              <Text style={styles.emptyTitle}>Sin avisos por ahora</Text>
              <Text style={styles.emptyText}>
                Aquí verás las reservas, confirmaciones y cancelaciones de tus citas.
              </Text>
            </View>
          )}

          {!loading &&
            !error &&
            items.map((item) => {
              const icon = ICONS[item.type] ?? {
                name: "notifications-outline" as const,
                color: palette.accentLink,
              };
              const unread = !item.readAt;
              return (
                <View key={item.id} style={[styles.row, unread && styles.rowUnread]}>
                  <View style={styles.iconWrap}>
                    <Ionicons name={icon.name} size={19} color={icon.color} />
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={styles.rowTitle} numberOfLines={1}>{item.title}</Text>
                    <Text style={styles.rowBody}>{item.body}</Text>
                    <Text style={styles.rowTime}>{formatWhen(item.createdAt)}</Text>
                  </View>
                  {unread && <View style={styles.unreadDot} />}
                </View>
              );
            })}
        </ScrollView>

        <Pressable style={sharedStyles.saveButton} onPress={onClose}>
          <Text style={sharedStyles.saveButtonText}>Listo</Text>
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
    borderTopLeftRadius: 14,
    borderTopRightRadius: 14,
    paddingHorizontal: 18,
    paddingBottom: 18,
    maxHeight: "88%",
  },
  sheetWide: {
    width: "100%",
    maxWidth: 480,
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
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: palette.border,
  },
  title: { fontSize: 18, fontWeight: "800", color: palette.text },
  subtitle: { fontSize: 12, color: palette.muted, marginTop: 2 },
  content: { paddingVertical: 12, gap: 8 },
  centered: { paddingVertical: 28, alignItems: "center" },
  empty: { alignItems: "center", paddingVertical: 30, gap: 6 },
  emptyIcon: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: palette.accentSoft,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  emptyTitle: { fontSize: 15, fontWeight: "700", color: palette.text },
  emptyText: {
    fontSize: 12,
    color: palette.muted,
    textAlign: "center",
    lineHeight: 18,
    maxWidth: 300,
  },
  row: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: palette.border,
  },
  rowUnread: { backgroundColor: palette.accentSoft, borderColor: palette.accentLight },
  iconWrap: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
  },
  rowTitle: { fontSize: 14, fontWeight: "700", color: palette.text },
  rowBody: { fontSize: 12, color: palette.text, lineHeight: 17 },
  rowTime: { fontSize: 11, color: palette.muted, marginTop: 2 },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: palette.accent,
    marginTop: 6,
  },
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
