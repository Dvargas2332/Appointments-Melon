import React, { useEffect, useMemo, useState } from "react";
import {
  View,
  Text,
  TextInput,
  Pressable,
  ScrollView,
  Linking,
  StyleSheet,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { LinearGradient } from "expo-linear-gradient";
import * as AuthSession from "expo-auth-session";
import * as WebBrowser from "expo-web-browser";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "../context/AuthContext";
import { MelonLogo } from "../components/MelonLogo";
import { getErrorMessage, LEGAL_BASE_URL, notify } from "../utils";
import { palette } from "../styles/theme";
import { api } from "../api/client";
import { RegisterSheet } from "./RegisterSheet";

WebBrowser.maybeCompleteAuthSession();

const TERMS_URL = `${LEGAL_BASE_URL}/legal/terms`;
const PRIVACY_URL = `${LEGAL_BASE_URL}/legal/privacy`;
const TERMS_STORAGE_KEY = "melon_terms_accepted_v1";

type OAuthProviderKey = "google" | "apple" | "x" | "facebook";

type OAuthProviderConfig = {
  key: OAuthProviderKey;
  label: string;
  short: string;
  color: string;
  clientId?: string;
  issuer?: string;
  authorizationEndpoint?: string;
  tokenEndpoint?: string;
  scopes: string[];
  audience?: string;
  envName: string;
};

const OAUTH_PROVIDERS: OAuthProviderConfig[] = [
  {
    key: "google",
    label: "Google",
    short: "G",
    color: "#DB4437",
    clientId: process.env.EXPO_PUBLIC_OAUTH_GOOGLE_CLIENT_ID as string | undefined,
    issuer: "https://accounts.google.com",
    scopes: ["openid", "profile", "email"],
    audience: process.env.EXPO_PUBLIC_OAUTH_GOOGLE_AUDIENCE as string | undefined,
    envName: "EXPO_PUBLIC_OAUTH_GOOGLE_CLIENT_ID",
  },
  {
    key: "apple",
    label: "Apple",
    short: "A",
    color: "#111111",
    clientId: process.env.EXPO_PUBLIC_OAUTH_APPLE_CLIENT_ID as string | undefined,
    authorizationEndpoint: "https://appleid.apple.com/auth/authorize",
    tokenEndpoint: "https://appleid.apple.com/auth/token",
    scopes: ["name", "email"],
    envName: "EXPO_PUBLIC_OAUTH_APPLE_CLIENT_ID",
  },
  {
    key: "x",
    label: "X",
    short: "X",
    color: "#000000",
    clientId: process.env.EXPO_PUBLIC_OAUTH_X_CLIENT_ID as string | undefined,
    authorizationEndpoint: "https://x.com/i/oauth2/authorize",
    tokenEndpoint: "https://api.x.com/2/oauth2/token",
    scopes: ["tweet.read", "users.read", "offline.access"],
    envName: "EXPO_PUBLIC_OAUTH_X_CLIENT_ID",
  },
  {
    key: "facebook",
    label: "Facebook",
    short: "f",
    color: "#1877F2",
    clientId: process.env.EXPO_PUBLIC_OAUTH_FACEBOOK_CLIENT_ID as string | undefined,
    authorizationEndpoint: "https://www.facebook.com/v19.0/dialog/oauth",
    tokenEndpoint: "https://graph.facebook.com/v19.0/oauth/access_token",
    scopes: ["email", "public_profile"],
    envName: "EXPO_PUBLIC_OAUTH_FACEBOOK_CLIENT_ID",
  },
];

export function LoginScreen({ onBack }: { onBack?: () => void } = {}) {
  const { login, loginWithTokens } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [termsAccepted, setTermsAccepted] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(TERMS_STORAGE_KEY)
      .then((value) => {
        if (value === "true") setTermsAccepted(true);
      })
      .catch(() => undefined);
  }, []);

  const setTermsConsent = async (value: boolean) => {
    setTermsAccepted(value);
    try {
      if (value) await AsyncStorage.setItem(TERMS_STORAGE_KEY, "true");
      else await AsyncStorage.removeItem(TERMS_STORAGE_KEY);
    } catch {
      // Si falla el almacenamiento, la casilla sigue funcionando en esta sesión.
    }
  };
  const [showForgotForm, setShowForgotForm] = useState(false);
  const [forgotEmail, setForgotEmail] = useState("");
  const [isSendingForgot, setIsSendingForgot] = useState(false);
  const [isAuthLoading, setIsAuthLoading] = useState(false);
  const [showRegisterSheet, setShowRegisterSheet] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  const oauthRedirectUri = useMemo(
    () => AuthSession.makeRedirectUri({ scheme: "melon", path: "oauth" }),
    [],
  );


  const handleLogin = async () => {
    setLoginError(null);
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setLoginError("Ingresa tu correo y contraseña.");
      return;
    }
    if (!trimmedEmail.includes("@") || !trimmedEmail.includes(".")) {
      setLoginError("Correo electrónico inválido.");
      return;
    }
    setIsAuthLoading(true);
    try {
      await login(trimmedEmail.toLowerCase(), password, undefined, rememberMe);
    } catch (err: unknown) {
      setLoginError(getErrorMessage(err, "Correo o contraseña incorrectos."));
    } finally {
      setIsAuthLoading(false);
    }
  };

  const handleForgotPassword = async () => {
    const targetEmail = (forgotEmail || email).trim();
    if (!targetEmail) {
      notify("Falta email", "Ingresa el correo para enviar el enlace de recuperación.");
      return;
    }
    if (!targetEmail.includes("@") || !targetEmail.includes(".")) {
      notify("Correo inválido", "Ingresa un correo electrónico válido.");
      return;
    }
    setIsSendingForgot(true);
    try {
      await api.auth.forgotPassword(targetEmail);
      notify("Enlace enviado", "Revisa tu correo para restablecer la contraseña.", "success");
      setShowForgotForm(false);
    } catch (err: unknown) {
      notify("Error", getErrorMessage(err, "No se pudo enviar el correo. Intenta más tarde."), "error");
    } finally {
      setIsSendingForgot(false);
    }
  };

  const handleOAuthLogin = async (provider: OAuthProviderConfig, consentOverride = false) => {
    if (!termsAccepted && !consentOverride) {
      notify(
        "Términos y condiciones",
        "Acepta los Términos y la Política de Privacidad para crear o entrar con tu cuenta.",
      );
      return;
    }
    if (!provider.clientId) {
      notify(
        provider.label,
        `Falta configurar ${provider.envName}. En cuanto agregues la credencial, este botón creará e iniciará la cuenta con ${provider.label}.`,
      );
      return;
    }
    setIsAuthLoading(true);
    try {
      const discovery: AuthSession.DiscoveryDocument = provider.issuer
        ? await AuthSession.fetchDiscoveryAsync(provider.issuer)
        : {
            authorizationEndpoint: provider.authorizationEndpoint as string,
            tokenEndpoint: provider.tokenEndpoint as string,
          };
      const request = new AuthSession.AuthRequest({
        clientId: provider.clientId,
        redirectUri: oauthRedirectUri,
        responseType: AuthSession.ResponseType.Code,
        scopes: provider.scopes,
        usePKCE: true,
        extraParams: provider.audience ? { audience: provider.audience } : undefined,
      });
      const result = await request.promptAsync(discovery);
      if (result.type !== "success") return;

      const code = (result as AuthSession.AuthSessionResult & { params?: Record<string, string> })
        .params?.code;
      if (!code) throw new Error("OAuth: falta el código de autorización");

      // Google necesita el client_secret para canjear el código, así que ese
      // paso se hace en la API y no en el dispositivo.
      if (provider.key === "google") {
        const data = await api.auth.oauthCode({
          provider: "google",
          code,
          redirectUri: request.redirectUri,
          codeVerifier: request.codeVerifier,
          acceptedTerms: true,
        });
        await loginWithTokens(data.token, data.refreshToken, rememberMe);
        return;
      }

      const tokenRes = await AuthSession.exchangeCodeAsync(
        {
          clientId: provider.clientId,
          code,
          redirectUri: oauthRedirectUri,
          extraParams: request.codeVerifier ? { code_verifier: request.codeVerifier } : undefined,
        },
        discovery,
      );
      const accessToken = tokenRes.accessToken;
      if (!accessToken) throw new Error("OAuth: no se recibió access_token");

      const data = await api.auth.oauthExchange({
        provider: provider.key,
        accessToken,
        idToken: tokenRes.idToken,
        acceptedTerms: true,
      });
      await loginWithTokens(data.token, data.refreshToken, rememberMe);
    } catch (err: unknown) {
      notify("Error", getErrorMessage(err, "No se pudo iniciar sesión."), "error");
    } finally {
      setIsAuthLoading(false);
    }
  };

  return (
    <>
      <View style={styles.fullBackground}>
        <SafeAreaView style={styles.safeLogin}>
          <StatusBar style="dark" />
          {onBack && (
            <Pressable
              style={styles.backLink}
              onPress={onBack}
              hitSlop={10}
              accessibilityLabel="Volver a los negocios"
            >
              <Ionicons name="chevron-back" size={18} color={palette.accentLink} />
              <Text style={styles.backLinkText}>Negocios</Text>
            </Pressable>
          )}
          <ScrollView contentContainerStyle={styles.loginFull} nestedScrollEnabled keyboardShouldPersistTaps="handled">
            <View style={styles.loginCardMock}>
              <View style={styles.loginLogo}>
                <MelonLogo size={76} />
              </View>
              <Text style={styles.loginTitleCenter}>Melon</Text>
              <Text style={styles.loginSubtitleCenter}>Agenda tus citas</Text>

              <View style={styles.formGap}>
                <View style={[styles.inputPillWhite, loginError ? styles.inputPillError : null]}>
                  <TextInput
                    placeholder="Correo electrónico"
                    placeholderTextColor={palette.muted}
                    style={styles.inputPillFieldWhite}
                    autoCapitalize="none"
                    keyboardType="email-address"
                    value={email}
                    onChangeText={(v) => { setEmail(v); setLoginError(null); }}
                  />
                </View>
                <View style={[styles.inputPillWhite, loginError ? styles.inputPillError : null]}>
                  <TextInput
                    placeholder="Contraseña"
                    placeholderTextColor={palette.muted}
                    style={[styles.inputPillFieldWhite, { flex: 1 }]}
                    secureTextEntry={!showPassword}
                    value={password}
                    onChangeText={(v) => { setPassword(v); setLoginError(null); }}
                  />
                  <Pressable
                    style={styles.passwordToggleButton}
                    onPress={() => setShowPassword((v) => !v)}
                    hitSlop={10}
                    accessibilityRole="button"
                    accessibilityLabel={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
                  >
                    <Ionicons name={showPassword ? "eye-off-outline" : "eye-outline"} size={20} color={palette.muted} />
                  </Pressable>
                </View>
                {loginError && (
                  <View style={styles.errorBanner}>
                    <Ionicons name="alert-circle" size={15} color={palette.danger} />
                    <Text style={styles.errorBannerText}>{loginError}</Text>
                  </View>
                )}
              </View>

              <View style={styles.loginHelpers}>
                <Pressable style={styles.rememberRow} onPress={() => setRememberMe((v) => !v)}>
                  <View style={[styles.rememberBox, rememberMe && styles.rememberBoxOn]}>
                    {rememberMe && <Text style={styles.rememberCheck}>✓</Text>}
                  </View>
                  <Text style={styles.loginHint}>Recordarme</Text>
                </Pressable>
                <Pressable onPress={() => setShowForgotForm((v) => !v)}>
                  <Text style={styles.loginLink}>¿Olvidaste tu contraseña?</Text>
                </Pressable>
              </View>

              {showForgotForm && (
                <View style={styles.forgotCard}>
                  <Text style={styles.fieldLabel}>Correo de recuperación</Text>
                  <TextInput
                    placeholder="tuemail@ejemplo.com"
                    placeholderTextColor={palette.muted}
                    style={styles.forgotInput}
                    autoCapitalize="none"
                    keyboardType="email-address"
                    value={forgotEmail}
                    onChangeText={setForgotEmail}
                  />
                  <Pressable
                    style={({ pressed }) => [styles.loginButton, pressed && styles.pressed]}
                    onPress={handleForgotPassword}
                    disabled={isSendingForgot}
                  >
                    <Text style={styles.loginButtonText}>{isSendingForgot ? "Enviando..." : "Enviar enlace"}</Text>
                  </Pressable>
                </View>
              )}

              <Pressable
                style={({ pressed }) => [styles.ctaWrapper, pressed && styles.pressed]}
                onPress={handleLogin}
                disabled={isAuthLoading}
              >
                <LinearGradient
                  colors={["#2F7D4A", "#6FBF8D"]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.loginCta}
                >
                  <Text style={styles.loginCtaText}>{isAuthLoading ? "Entrando…" : "Entrar"}</Text>
                </LinearGradient>
              </Pressable>

              <View style={styles.loginSocialBlock}>
                <Text style={[styles.loginHint, { textAlign: "center" }]}>
                  O crea tu cuenta con
                </Text>
                <View style={styles.socialRowCircle}>
                  {OAUTH_PROVIDERS.map((provider) => (
                    <Pressable
                      key={provider.key}
                      style={styles.socialCircle}
                      onPress={() => handleOAuthLogin(provider)}
                      disabled={isAuthLoading}
                      accessibilityRole="button"
                      accessibilityLabel={`Continuar con ${provider.label}`}
                    >
                      <Text style={[styles.socialCircleText, { color: provider.color }]}>
                        {provider.short}
                      </Text>
                    </Pressable>
                  ))}
                </View>
                <Pressable
                  style={styles.consentRow}
                  onPress={() => setTermsConsent(!termsAccepted)}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: termsAccepted }}
                >
                  <View style={[styles.consentBox, termsAccepted && styles.consentBoxOn]}>
                    {termsAccepted && <Text style={styles.consentCheck}>✓</Text>}
                  </View>
                  <Text style={styles.consentText}>
                    Acepto los{" "}
                    <Text style={styles.loginLink} onPress={() => Linking.openURL(TERMS_URL)}>
                      Términos
                    </Text>{" "}
                    y la{" "}
                    <Text style={styles.loginLink} onPress={() => Linking.openURL(PRIVACY_URL)}>
                      Política de Privacidad
                    </Text>
                  </Text>
                </Pressable>
                <Pressable
                  style={{ marginTop: 10 }}
                  onPress={() => setShowRegisterSheet(true)}
                >
                  <Text style={styles.loginLink}>¿No tienes cuenta? Crea una</Text>
                </Pressable>
              </View>
            </View>
          </ScrollView>
        </SafeAreaView>
      </View>

      {showRegisterSheet && (
        <RegisterSheet
          onClose={() => setShowRegisterSheet(false)}
          onSuccess={() => setShowRegisterSheet(false)}
          socialProviders={OAUTH_PROVIDERS.map((provider) => ({
            key: provider.key,
            label: provider.short,
            color: provider.color,
          }))}
          onSocialLogin={(key) => {
            const provider = OAUTH_PROVIDERS.find((item) => item.key === key);
            if (provider) {
              // El registro ya exigió aceptar los términos.
              setTermsConsent(true);
              handleOAuthLogin(provider, true);
            }
          }}
        />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  fullBackground: { flex: 1, backgroundColor: palette.background },
  safeLogin: { flex: 1 },
  backLink: {
    position: "absolute",
    top: 8,
    left: 16,
    zIndex: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    paddingVertical: 6,
    paddingRight: 8,
  },
  backLinkText: { fontSize: 14, fontWeight: "600", color: palette.accentLink },
  loginFull: {
    flexGrow: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingVertical: 32,
    paddingHorizontal: 20,
  },
  loginCardMock: {
    width: "100%",
    maxWidth: 400,
    gap: 14,
    alignItems: "stretch",
  },
  loginLogo: { alignItems: "center", marginBottom: 4 },
  loginTitleCenter: {
    textAlign: "center",
    color: palette.text,
    fontSize: 34,
    fontWeight: "700",
    letterSpacing: -0.5,
  },
  loginSubtitleCenter: { textAlign: "center", color: palette.muted, fontSize: 15, marginBottom: 8 },
  formGap: { gap: 10 },
  inputPillWhite: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: palette.card,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#D1D1D6",
    paddingHorizontal: 14,
    minHeight: 46,
  },
  inputPillFieldWhite: { flex: 1, fontSize: 15, color: palette.text, paddingVertical: 12 },
  passwordToggleButton: { padding: 4 },
  loginHelpers: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  rememberRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  rememberBox: {
    width: 18,
    height: 18,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: palette.chevron,
    backgroundColor: palette.card,
    alignItems: "center",
    justifyContent: "center",
  },
  rememberBoxOn: { backgroundColor: palette.accent, borderColor: palette.accent },
  rememberCheck: { color: "#fff", fontSize: 11, fontWeight: "700" },
  loginHint: { fontSize: 14, color: palette.text },
  loginLink: { fontSize: 14, color: palette.accentLink, fontWeight: "500" },
  forgotCard: {
    backgroundColor: palette.card,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: palette.border,
    padding: 14,
    gap: 8,
  },
  fieldLabel: { fontSize: 12, color: palette.muted, fontWeight: "600" },
  forgotInput: {
    backgroundColor: palette.card,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#D1D1D6",
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    color: palette.text,
    minHeight: 44,
  },
  loginButton: {
    backgroundColor: palette.accentLight,
    borderRadius: 10,
    paddingVertical: 11,
    alignItems: "center",
  },
  loginButtonText: { color: palette.accentInk, fontWeight: "600", fontSize: 15 },
  ctaWrapper: {
    borderRadius: 12,
    overflow: "hidden",
    shadowColor: "#2F7D4A",
    shadowOpacity: 0.22,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
  },
  loginCta: {
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
  },
  loginCtaText: {
    color: "#FFFFFF",
    fontWeight: "600",
    fontSize: 16,
    textShadowColor: "rgba(0,0,0,0.18)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  loginSocialBlock: { gap: 10, alignItems: "center", marginTop: 4 },
  socialRowCircle: { flexDirection: "row", justifyContent: "center", gap: 12, marginTop: 4 },
  socialCircle: {
    width: 46,
    height: 46,
    borderRadius: 23,
    borderWidth: 1,
    borderColor: palette.accentLight,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: palette.card,
  },
  socialCircleText: { fontWeight: "700", fontSize: 16 },
  consentRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 14,
    alignSelf: "center",
    maxWidth: 320,
  },
  consentBox: {
    width: 18,
    height: 18,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: palette.border,
    alignItems: "center",
    justifyContent: "center",
  },
  consentBoxOn: { backgroundColor: palette.accentPastel, borderColor: palette.accentPastel },
  consentCheck: { color: palette.accentInk, fontSize: 11, fontWeight: "700" },
  consentText: { flex: 1, fontSize: 11, color: palette.muted, lineHeight: 16 },
  pressed: { opacity: 0.6 },
  inputPillError: { borderColor: palette.danger },
  errorBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 2,
  },
  errorBannerText: { color: palette.danger, fontSize: 13, flex: 1 },
});
