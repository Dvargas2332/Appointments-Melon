import React, { useState } from "react";
import {
  View,
  Text,
  TextInput,
  Pressable,
  ScrollView,
  KeyboardAvoidingView,
  StyleSheet,
  Platform,
  Linking,
  useWindowDimensions,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "../context/AuthContext";
import { api } from "../api/client";
import { sharedStyles, palette } from "../styles/theme";
import { getErrorMessage, LEGAL_BASE_URL, notify } from "../utils";
import { UserKind } from "../types";

const TERMS_URL = `${LEGAL_BASE_URL}/legal/terms`;
const PRIVACY_URL = `${LEGAL_BASE_URL}/legal/privacy`;

type IconName = React.ComponentProps<typeof Ionicons>["name"];

type Props = {
  onClose: () => void;
  onSuccess: () => void;
  socialProviders: { key: string; label: string; color: string }[];
  onSocialLogin: (provider: string) => void;
};

export function RegisterSheet({ onClose, onSuccess, socialProviders, onSocialLogin }: Props) {
  const { login } = useAuth();
  const { width } = useWindowDimensions();
  const isWide = width >= 720;

  const [kind, setKind] = useState<UserKind | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);

  const validate = () => {
    if (!kind) {
      notify("Tipo de cuenta", "Selecciona si quieres crear cuenta de Cliente o Empresa.");
      return false;
    }
    if (!name.trim()) {
      notify("Nombre requerido", "Por favor ingresa tu nombre.");
      return false;
    }
    if (!email.trim() || !email.includes("@")) {
      notify("Correo inválido", "Por favor ingresa un correo válido.");
      return false;
    }
    if (password.length < 8) {
      notify("Contraseña muy corta", "La contraseña debe tener al menos 8 caracteres.");
      return false;
    }
    if (!/[A-Z]/.test(password)) {
      notify("Contraseña débil", "La contraseña debe tener al menos una letra mayúscula.");
      return false;
    }
    if (!/[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(password)) {
      notify("Contraseña débil", "La contraseña debe tener al menos un símbolo (ej. !, @, #).");
      return false;
    }
    if (kind === "business" && !businessName.trim()) {
      notify("Nombre de empresa requerido", "Por favor ingresa el nombre de tu empresa.");
      return false;
    }
    if (!termsAccepted) {
      notify("Términos requeridos", "Debes aceptar los Términos y Condiciones para continuar.");
      return false;
    }
    return true;
  };

  const handleRegister = async () => {
    if (!validate()) return;
    setSubmitting(true);
    try {
      const normalizedEmail = email.trim().toLowerCase();
      if (kind === "client") {
        await api.users.registerClient({
          name: name.trim(),
          email: normalizedEmail,
          password,
          acceptedTerms: true,
        });
      } else {
        await api.users.registerBusiness({
          name: businessName.trim(),
          email: normalizedEmail,
          password,
          role: "BUSINESS_OWNER",
          acceptedTerms: true,
        });
      }
      await login(normalizedEmail, password, kind!);
      onSuccess();
    } catch (err: unknown) {
      notify("Error al registrar", getErrorMessage(err, "No se pudo crear la cuenta."), "error");
    } finally {
      setSubmitting(false);
    }
  };

  const kindCard = (value: UserKind, icon: IconName, title: string, hint: string) => {
    const active = kind === value;
    return (
      <Pressable
        key={value}
        style={[styles.kindCard, active && styles.kindCardActive]}
        onPress={() => setKind(value)}
      >
        <Ionicons name={icon} size={20} color={active ? palette.accentLink : palette.muted} />
        <View style={{ flex: 1 }}>
          <Text style={[styles.kindTitle, active && styles.kindTitleActive]}>{title}</Text>
          <Text style={styles.kindHint}>{hint}</Text>
        </View>
        <Ionicons
          name={active ? "radio-button-on" : "radio-button-off"}
          size={18}
          color={active ? palette.accentLink : palette.border}
        />
      </Pressable>
    );
  };

  return (
    <View style={[styles.overlay, isWide && styles.overlayWide]}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        keyboardVerticalOffset={Platform.OS === "ios" ? 60 : 0}
        style={[styles.card, isWide && styles.cardWide]}
      >
        {!isWide && <View style={styles.handle} />}

        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>Crear cuenta</Text>
            <Text style={styles.subtitle}>Elige cómo vas a usar Melon.</Text>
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
          <Text style={styles.sectionLabel}>TIPO DE CUENTA</Text>
          <View style={styles.kindRow}>
            {kindCard("client", "person-outline", "Cliente", "Reservo citas")}
            {kindCard("business", "storefront-outline", "Negocio", "Recibo reservas")}
          </View>

          {socialProviders.length > 0 && (
            <>
              <View style={styles.socialBtns}>
                {socialProviders.map((provider) => (
                  <Pressable
                    key={provider.key}
                    style={[styles.socialCircle, { borderColor: provider.color }]}
                    onPress={() => {
                      if (!termsAccepted) {
                        notify(
                          "Términos requeridos",
                          "Debes aceptar los Términos y Condiciones para continuar.",
                        );
                        return;
                      }
                      onSocialLogin(provider.key);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`Continuar con ${provider.label}`}
                  >
                    <Text style={[styles.socialCircleText, { color: provider.color }]}>
                      {provider.label}
                    </Text>
                  </Pressable>
                ))}
              </View>

              <View style={styles.divider}>
                <View style={styles.dividerLine} />
                <Text style={styles.dividerText}>o con tu correo</Text>
                <View style={styles.dividerLine} />
              </View>
            </>
          )}

          <Text style={styles.sectionLabel}>TUS DATOS</Text>

          <Text style={sharedStyles.fieldLabel}>Nombre completo</Text>
          <TextInput
            style={[sharedStyles.input, styles.input]}
            value={name}
            onChangeText={setName}
            autoCapitalize="words"
            autoComplete="name"
            maxLength={120}
          />

          {kind === "business" && (
            <>
              <Text style={sharedStyles.fieldLabel}>Nombre de la empresa</Text>
              <TextInput
                style={[sharedStyles.input, styles.input]}
                value={businessName}
                onChangeText={setBusinessName}
                placeholder="Ej. Barbería Central"
                autoComplete="organization"
                maxLength={120}
              />
            </>
          )}

          <Text style={sharedStyles.fieldLabel}>Correo electrónico</Text>
          <TextInput
            style={[sharedStyles.input, styles.input]}
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
            placeholder="ana@correo.com"
            autoComplete="email"
            maxLength={254}
          />

          <Text style={sharedStyles.fieldLabel}>Contraseña</Text>
          <View style={styles.passwordRow}>
            <TextInput
              style={[sharedStyles.input, styles.input, styles.passwordInput]}
              value={password}
              onChangeText={setPassword}
              secureTextEntry={!showPassword}
              autoCapitalize="none"
              autoComplete="new-password"
              textContentType="none"
              maxLength={128}
            />
            <Pressable
              style={styles.eyeBtn}
              onPress={() => setShowPassword((value) => !value)}
              hitSlop={8}
              accessibilityLabel={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
            >
              <Ionicons name={showPassword ? "eye-off" : "eye"} size={20} color={palette.muted} />
            </Pressable>
          </View>
          <Text style={sharedStyles.hint}>8 caracteres, una mayúscula y un símbolo.</Text>

          <Pressable style={styles.termsRow} onPress={() => setTermsAccepted((value) => !value)}>
            <View style={[styles.checkbox, termsAccepted && styles.checkboxChecked]}>
              {termsAccepted && <Ionicons name="checkmark" size={13} color="#fff" />}
            </View>
            <Text style={styles.termsText}>
              Acepto los{" "}
              <Text style={styles.termsLink} onPress={() => Linking.openURL(TERMS_URL)}>
                Términos y Condiciones
              </Text>
              {" "}y la{" "}
              <Text style={styles.termsLink} onPress={() => Linking.openURL(PRIVACY_URL)}>
                Política de Privacidad
              </Text>
            </Text>
          </Pressable>

          <Pressable
            style={({ pressed }) => [
              styles.submitButton,
              (submitting || !kind || !termsAccepted) && styles.disabled,
              pressed && sharedStyles.pressed,
            ]}
            onPress={handleRegister}
            disabled={submitting || !kind || !termsAccepted}
          >
            <Text style={styles.submitText}>{submitting ? "Creando…" : "Crear cuenta"}</Text>
          </Pressable>

          <Pressable
            style={styles.cancelLink}
            onPress={onClose}
            disabled={submitting}
            accessibilityLabel="Cancelar y cerrar"
          >
            <Text style={styles.cancelText}>Cancelar</Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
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
  overlayWide: { justifyContent: "center", alignItems: "center", padding: 24 },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(0,0,0,0.45)" },
  card: {
    backgroundColor: palette.card,
    borderTopLeftRadius: 14,
    borderTopRightRadius: 14,
    paddingHorizontal: 18,
    paddingBottom: 18,
    maxHeight: "92%",
    gap: 8,
  },
  cardWide: {
    width: "100%",
    maxWidth: 520,
    borderRadius: 14,
    borderTopLeftRadius: 14,
    borderTopRightRadius: 14,
    paddingHorizontal: 24,
    paddingTop: 4,
    paddingBottom: 20,
    maxHeight: "88%",
    borderWidth: 1,
    borderColor: palette.border,
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: palette.border,
    marginTop: 10,
    marginBottom: 4,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: palette.border,
  },
  title: { fontSize: 18, fontWeight: "800", color: palette.text },
  subtitle: { fontSize: 12, color: palette.muted, marginTop: 2 },
  scroll: { flexShrink: 1 },
  content: { gap: 10, paddingTop: 12, paddingBottom: 4 },
  sectionLabel: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.7,
    color: palette.muted,
    marginTop: 8,
  },
  kindRow: { flexDirection: "row", gap: 10 },
  kindCard: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: palette.border,
    backgroundColor: palette.card,
  },
  kindCardActive: { borderColor: palette.accentLink, backgroundColor: palette.accentSoft },
  kindTitle: { fontSize: 13, fontWeight: "700", color: palette.text },
  kindTitleActive: { color: palette.accentLink },
  kindHint: { fontSize: 11, color: palette.muted, marginTop: 1 },
  divider: { flexDirection: "row", alignItems: "center", gap: 10, marginVertical: 4 },
  dividerLine: { flex: 1, height: 1, backgroundColor: palette.border },
  dividerText: { fontSize: 11, color: palette.muted },
  socialBtns: { flexDirection: "row", gap: 10, justifyContent: "center", marginTop: 4 },
  socialCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#fff",
  },
  socialCircleText: { fontWeight: "800", fontSize: 14 },
  input: { backgroundColor: "#fff", borderColor: "#d7ddea", minHeight: 44 },
  passwordRow: { flexDirection: "row", alignItems: "center" },
  passwordInput: { flex: 1, borderTopRightRadius: 0, borderBottomRightRadius: 0 },
  eyeBtn: {
    height: 44,
    paddingHorizontal: 12,
    justifyContent: "center",
    borderWidth: 1,
    borderLeftWidth: 0,
    borderColor: "#d7ddea",
    borderTopRightRadius: 8,
    borderBottomRightRadius: 8,
    backgroundColor: "#fff",
  },
  termsRow: { flexDirection: "row", alignItems: "flex-start", gap: 9, marginTop: 4 },
  checkbox: {
    width: 19,
    height: 19,
    borderRadius: 4,
    borderWidth: 2,
    borderColor: palette.accentLink,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 1,
  },
  checkboxChecked: { backgroundColor: palette.accentLink },
  termsText: { flex: 1, fontSize: 12, color: palette.muted, lineHeight: 18 },
  termsLink: { color: palette.accentLink, fontWeight: "600" },
  submitButton: {
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: palette.accentLight,
    marginTop: 8,
  },
  submitText: { fontSize: 14, fontWeight: "700", color: palette.accentInk },
  cancelLink: { alignItems: "center", paddingVertical: 10 },
  cancelText: { fontSize: 13, fontWeight: "500", color: palette.muted },
  disabled: { opacity: 0.55 },
});
