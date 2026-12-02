import React, { useCallback, useEffect, useRef, useState } from "react";
import { Animated, Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { palette } from "../styles/theme";
import {
  ConfirmInput,
  setOverlayListeners,
  ToastInput,
  ToastVariant,
} from "../utils";

type Toast = ToastInput & { id: string };
type ConfirmRequest = ConfirmInput & { id: string };

type IconName = React.ComponentProps<typeof Ionicons>["name"];

const TONES: Record<ToastVariant, { icon: IconName; color: string; tint: string }> = {
  success: { icon: "checkmark-circle", color: palette.accentLink, tint: "#eef8f0" },
  error: { icon: "alert-circle", color: "#d92d20", tint: "#fff3f2" },
  info: { icon: "information-circle", color: "#2563eb", tint: "#eef4ff" },
};

export function OverlayHost() {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [confirmRequest, setConfirmRequest] = useState<ConfirmRequest | null>(null);
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const insets = useSafeAreaInsets();

  const removeToast = useCallback((id: string) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
    const timer = timers.current[id];
    if (timer) {
      clearTimeout(timer);
      delete timers.current[id];
    }
  }, []);

  const pushToast = useCallback(
    (input: ToastInput) => {
      const id = `${Date.now()}-${Math.random().toString(16).slice(2)}`;
      setToasts((current) => [...current.slice(-2), { ...input, id }]);
      timers.current[id] = setTimeout(() => removeToast(id), 4500);
    },
    [removeToast],
  );

  const pushConfirm = useCallback((input: ConfirmInput) => {
    setConfirmRequest({ ...input, id: `${Date.now()}` });
  }, []);

  useEffect(() => {
    setOverlayListeners(pushToast, pushConfirm);
    const activeTimers = timers.current;
    return () => {
      setOverlayListeners(null, null);
      Object.values(activeTimers).forEach(clearTimeout);
    };
  }, [pushToast, pushConfirm]);

  const acceptConfirm = () => {
    const pending = confirmRequest;
    setConfirmRequest(null);
    pending?.onConfirm();
  };

  return (
    <View style={styles.layer} pointerEvents="box-none">
      <View
        style={[styles.toastStack, { top: insets.top + 12 }]}
        pointerEvents="box-none"
      >
        {toasts.map((toast) => (
          <ToastCard key={toast.id} toast={toast} onClose={() => removeToast(toast.id)} />
        ))}
      </View>

      {confirmRequest && (
        <View style={styles.confirmOverlay}>
          <Pressable style={styles.backdrop} onPress={() => setConfirmRequest(null)} />
          <View style={styles.confirmCard}>
            <Text style={styles.confirmTitle}>{confirmRequest.title}</Text>
            <Text style={styles.confirmMessage}>{confirmRequest.message}</Text>
            <View style={styles.confirmActions}>
              <Pressable
                style={[styles.confirmButton, styles.cancelButton]}
                onPress={() => setConfirmRequest(null)}
              >
                <Text style={styles.cancelText}>Cancelar</Text>
              </Pressable>
              <Pressable
                style={[
                  styles.confirmButton,
                  confirmRequest.destructive ? styles.dangerButton : styles.acceptButton,
                ]}
                onPress={acceptConfirm}
              >
                <Text
                  style={[
                    styles.acceptText,
                    confirmRequest.destructive && styles.dangerText,
                  ]}
                >
                  {confirmRequest.confirmLabel}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      )}
    </View>
  );
}

function ToastCard({ toast, onClose }: { toast: Toast; onClose: () => void }) {
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(-12)).current;
  const tone = TONES[toast.variant ?? "info"];

  useEffect(() => {
    Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration: 180, useNativeDriver: false }),
      Animated.timing(translateY, { toValue: 0, duration: 180, useNativeDriver: false }),
    ]).start();
  }, [opacity, translateY]);

  return (
    <Animated.View
      style={[styles.toast, { opacity, transform: [{ translateY }], borderColor: tone.color }]}
    >
      <View style={[styles.toastIcon, { backgroundColor: tone.tint }]}>
        <Ionicons name={tone.icon} size={20} color={tone.color} />
      </View>
      <View style={styles.toastBody}>
        <Text style={styles.toastTitle}>{toast.title}</Text>
        {!!toast.message && <Text style={styles.toastMessage}>{toast.message}</Text>}
      </View>
      <Pressable onPress={onClose} hitSlop={10} accessibilityLabel="Cerrar aviso">
        <Ionicons name="close" size={18} color={palette.muted} />
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  layer: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 100000,
    elevation: 1000,
  },
  toastStack: {
    position: "absolute",
    left: 16,
    right: 16,
    alignItems: "center",
    gap: 8,
  },
  toast: {
    width: "100%",
    maxWidth: 440,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    backgroundColor: palette.card,
    shadowColor: "#000",
    shadowOpacity: 0.16,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
  },
  toastIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  toastBody: { flex: 1, gap: 2 },
  toastTitle: { fontSize: 14, fontWeight: "700", color: palette.text },
  toastMessage: { fontSize: 12, color: palette.muted, lineHeight: 17 },
  confirmOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(0,0,0,0.45)" },
  confirmCard: {
    width: "100%",
    maxWidth: 420,
    backgroundColor: palette.card,
    borderRadius: 16,
    padding: 20,
    gap: 8,
    borderWidth: 1,
    borderColor: palette.border,
    shadowColor: "#000",
    shadowOpacity: 0.2,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 12 },
  },
  confirmTitle: { fontSize: 16, fontWeight: "700", color: palette.text },
  confirmMessage: { fontSize: 13, color: palette.muted, lineHeight: 19 },
  confirmActions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 8,
    marginTop: 8,
  },
  confirmButton: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 10 },
  cancelButton: { borderWidth: 1, borderColor: palette.border, backgroundColor: palette.card },
  cancelText: { fontSize: 13, fontWeight: "600", color: palette.text },
  acceptButton: { backgroundColor: palette.accentLight },
  dangerButton: { backgroundColor: "#d92d20" },
  acceptText: { fontSize: 13, fontWeight: "600", color: palette.accentInk },
  dangerText: { color: "#fff" },
});
