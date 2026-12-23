import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  Pressable,
  TextInput,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  useWindowDimensions,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "../context/AuthContext";
import { api } from "../api/client";
import { sharedStyles, palette } from "../styles/theme";
import { confirmAction, getErrorMessage, initialsFromName, notify } from "../utils";

const DELETE_REASONS: { key: string; label: string }[] = [
  { key: "no_longer_needed", label: "Ya no necesito la agenda" },
  { key: "too_expensive", label: "Me resulta caro" },
  { key: "missing_features", label: "Le faltan funciones que necesito" },
  { key: "bugs", label: "Tuve errores o problemas técnicos" },
  { key: "switched", label: "Me pasé a otra aplicación" },
  { key: "privacy", label: "No quiero seguir compartiendo mis datos" },
  { key: "other", label: "Otro motivo" },
  { key: "unspecified", label: "Prefiero no decirlo" },
];

type Section = "main" | "profile" | "notifications" | "delete";

type Props = {
  onClose: () => void;
  initialSection?: Section;
  onEditBusiness?: () => void;
};

export function AccountScreen({ onClose, initialSection, onEditBusiness }: Props) {
  const { user, token, logout, refreshUser } = useAuth();
  const isBusiness = user?.kind === "business";
  const { width } = useWindowDimensions();
  const isWide = width >= 720;

  const [section, setSection] = useState<Section>(initialSection ?? "main");
  const [profileName, setProfileName] = useState("");
  const [profilePhone, setProfilePhone] = useState("");
  const [profileEmail, setProfileEmail] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [repeatPassword, setRepeatPassword] = useState("");
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [profileLoading, setProfileLoading] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [notifyApp, setNotifyApp] = useState(true);
  const [notifyEmail, setNotifyEmail] = useState(true);
  const [notifySms, setNotifySms] = useState(false);
  const [savingNotifications, setSavingNotifications] = useState(false);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [reason, setReason] = useState("");
  const [comment, setComment] = useState("");
  const [deleting, setDeleting] = useState(false);

  const resetDeleteForm = () => {
    setSection("main");
    setPassword("");
    setReason("");
    setComment("");
  };

  useEffect(() => {
    if (!token) return;
    let active = true;
    setProfileLoading(true);
    api.users
      .me(token)
      .then((me) => {
        if (!active) return;
        setProfileName(me.name ?? "");
        setProfilePhone(me.phone ?? "");
        setProfileEmail(me.email);
        setNotifyApp(me.notifyApp ?? true);
        setNotifyEmail(me.notifyEmail ?? true);
        setNotifySms(me.notifySms ?? false);
      })
      .catch((err) => {
        if (active) setProfileError(getErrorMessage(err, "No se pudieron cargar tus datos."));
      })
      .finally(() => {
        if (active) setProfileLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token]);

  const openProfile = () => {
    setProfileError(null);
    setCurrentPassword("");
    setNewPassword("");
    setRepeatPassword("");
    setSection("profile");
  };

  const saveProfile = async () => {
    if (!token) return;
    if (!profileName.trim()) {
      setProfileError("El nombre no puede quedar vacío.");
      return;
    }
    if (!profileEmail.trim()) {
      setProfileError("El correo no puede quedar vacío.");
      return;
    }

    const normalizedEmail = profileEmail.trim().toLowerCase();
    const wantsEmailChange = normalizedEmail !== (user?.email ?? "").trim().toLowerCase();
    const wantsPasswordChange = Boolean(currentPassword || newPassword || repeatPassword);
    if (wantsPasswordChange) {
      if (!currentPassword) {
        setProfileError("Escribe tu contraseña actual para cambiarla.");
        return;
      }
      if (newPassword.length < 8) {
        setProfileError("La nueva contraseña debe tener al menos 8 caracteres.");
        return;
      }
      if (!/[A-Z]/.test(newPassword)) {
        setProfileError("La nueva contraseña debe tener al menos una mayúscula.");
        return;
      }
      if (!/[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(newPassword)) {
        setProfileError("La nueva contraseña debe tener al menos un símbolo.");
        return;
      }
      if (newPassword !== repeatPassword) {
        setProfileError("Las contraseñas nuevas no coinciden.");
        return;
      }
    }
    if (wantsEmailChange && !currentPassword) {
      setProfileError("Escribe tu contraseña actual para cambiar el correo.");
      return;
    }

    setSavingProfile(true);
    setProfileError(null);
    try {
      await api.users.updateMe(token, {
        name: profileName.trim(),
        phone: profilePhone.trim() || null,
        email: normalizedEmail,
        ...(wantsEmailChange || wantsPasswordChange ? { currentPassword } : {}),
        ...(wantsPasswordChange ? { newPassword } : {}),
      });
      await refreshUser();
      setCurrentPassword("");
      setNewPassword("");
      setRepeatPassword("");
      notify("Perfil actualizado", "Tus datos se guardaron correctamente.", "success");
      setSection("main");
    } catch (err) {
      setProfileError(getErrorMessage(err, "No se pudo guardar el perfil."));
    } finally {
      setSavingProfile(false);
    }
  };

  const saveNotifications = async () => {
    if (!token) return;
    setSavingNotifications(true);
    try {
      await api.users.updateMe(token, { notifyApp, notifyEmail, notifySms });
      await refreshUser();
      notify("Notificaciones actualizadas", "Tus preferencias se guardaron.", "success");
      setSection("main");
    } catch (err) {
      notify("Error", getErrorMessage(err, "No se pudieron guardar las preferencias."), "error");
    } finally {
      setSavingNotifications(false);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!reason) {
      notify("Cuéntanos el motivo", "Elige una opción para saber qué podemos mejorar.");
      return;
    }
    if (!password.trim()) {
      notify("Contraseña requerida", "Ingresa tu contraseña para confirmar.");
      return;
    }
    if (!token) return;
    setDeleting(true);
    try {
      await api.users.deleteMe(token, password, reason, comment.trim() || undefined);
      await logout();
    } catch (err) {
      notify("Error", getErrorMessage(err, "No se pudo eliminar la cuenta."), "error");
    } finally {
      setDeleting(false);
    }
  };

  const handleLogout = () => {
    confirmAction("Cerrar sesión", "¿Quieres salir de tu cuenta?", "Salir", () => {
      logout();
      onClose();
    }, true);
  };

  return (
    <View style={[styles.overlay, isWide && styles.overlayWide]}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <View style={[styles.sheet, isWide && styles.sheetWide]}>
        {!isWide && <View style={styles.handle} />}

        <View style={[styles.header, isWide && styles.headerWide]}>
          {section !== "main" && (
            <Pressable
              onPress={() => {
                if (section === "delete") {
                  resetDeleteForm();
                } else {
                  setProfileError(null);
                  setSection("main");
                }
              }}
              hitSlop={10}
              accessibilityLabel="Volver"
            >
              <Ionicons name="arrow-back" size={20} color={palette.text} />
            </Pressable>
          )}
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>
              {section === "delete"
                ? "Eliminar cuenta"
                : section === "profile"
                  ? "Mi perfil"
                  : section === "notifications"
                    ? "Notificaciones"
                    : "Mi cuenta"}
            </Text>
            {section === "main" && (
              <Text style={styles.subtitle}>Administra tu perfil y tu sesión.</Text>
            )}
          </View>
          <Pressable onPress={onClose} hitSlop={10} accessibilityLabel="Cerrar">
            <Ionicons name="close" size={20} color={palette.text} />
          </Pressable>
        </View>

        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
          {section === "main" && (
            <>
              <View style={styles.infoCard}>
                <View style={styles.avatar}>
                  <Text style={styles.avatarText}>{initialsFromName(user?.name || user?.email)}</Text>
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={styles.profileName} numberOfLines={1}>
                    {user?.name || "Tu cuenta"}
                  </Text>
                  <Text style={styles.profileEmail} numberOfLines={1}>{user?.email}</Text>
                </View>
                <View style={styles.kindChip}>
                  <Text style={styles.kindChipText}>{isBusiness ? "Negocio" : "Cliente"}</Text>
                </View>
              </View>

              <Text style={styles.sectionLabel}>CUENTA</Text>
              {isBusiness && onEditBusiness && (
                <Pressable style={styles.row} onPress={onEditBusiness}>
                  <View style={styles.rowLeft}>
                    <Ionicons name="storefront-outline" size={20} color={palette.text} />
                    <Text style={styles.rowText}>Datos del negocio</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={16} color={palette.muted} />
                </Pressable>
              )}
              <Pressable
                style={[styles.row, isBusiness && onEditBusiness ? styles.rowMiddle : undefined]}
                onPress={openProfile}
              >
                <View style={styles.rowLeft}>
                  <Ionicons name="person-circle-outline" size={20} color={palette.text} />
                  <Text style={styles.rowText}>Mi perfil</Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color={palette.muted} />
              </Pressable>
              <Pressable
                style={[styles.row, styles.rowMiddle]}
                onPress={() => setSection("notifications")}
              >
                <View style={styles.rowLeft}>
                  <Ionicons name="notifications-outline" size={20} color={palette.text} />
                  <Text style={styles.rowText}>Notificaciones</Text>
                </View>
                <View style={styles.rowRight}>
                  <Text style={styles.rowValue}>
                    {notifyApp ? "En la app" : "Silenciadas"}
                  </Text>
                  <Ionicons name="chevron-forward" size={16} color={palette.muted} />
                </View>
              </Pressable>
              <Pressable style={[styles.row, styles.rowLast]} onPress={handleLogout}>
                <View style={styles.rowLeft}>
                  <Ionicons name="log-out-outline" size={20} color={palette.text} />
                  <Text style={styles.rowText}>Cerrar sesión</Text>
                </View>
              </Pressable>
            </>
          )}

          {section === "profile" && (
            <>
              {profileLoading ? (
                <View style={styles.profileLoading}>
                  <ActivityIndicator color={palette.accent} />
                </View>
              ) : (
                <>
                  <View style={styles.profileHead}>
                    <View style={styles.avatar}>
                      <Text style={styles.avatarText}>
                        {initialsFromName(profileName || user?.email)}
                      </Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.email} numberOfLines={1}>{profileName || "Tu perfil"}</Text>
                      <Text style={styles.kind}>
                        {isBusiness ? "Cuenta de negocio" : "Cuenta de cliente"}
                      </Text>
                    </View>
                  </View>

                  <Text style={sharedStyles.fieldLabel}>Nombre</Text>
                  <TextInput
                    style={sharedStyles.input}
                    value={profileName}
                    onChangeText={(value) => { setProfileName(value); setProfileError(null); }}
                    placeholder="Tu nombre"
                    autoComplete="name"
                    maxLength={120}
                  />

                  <Text style={sharedStyles.fieldLabel}>Teléfono</Text>
                  <TextInput
                    style={sharedStyles.input}
                    value={profilePhone}
                    onChangeText={setProfilePhone}
                    placeholder="+506 8888 8888"
                    keyboardType="phone-pad"
                    autoComplete="off"
                    maxLength={32}
                  />

                  <Text style={sharedStyles.fieldLabel}>Correo electrónico</Text>
                  <TextInput
                    style={sharedStyles.input}
                    value={profileEmail}
                    onChangeText={(value) => { setProfileEmail(value); setProfileError(null); }}
                    placeholder="tu@correo.com"
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoComplete="email"
                    maxLength={254}
                  />

                  <Text style={styles.sectionLabel}>SEGURIDAD</Text>
                  <Text style={styles.reasonHint}>
                    La contraseña actual se exige para cambiar el correo o la contraseña.
                  </Text>

                  <Text style={sharedStyles.fieldLabel}>Contraseña actual</Text>
                  <View style={styles.profilePasswordRow}>
                    <TextInput
                      style={[sharedStyles.input, styles.passwordInput]}
                      value={currentPassword}
                      onChangeText={setCurrentPassword}
                      secureTextEntry={!showCurrentPassword}
                      placeholder="Tu contraseña actual"
                      autoCapitalize="none"
                      autoComplete="off"
                      textContentType="none"
                      maxLength={128}
                    />
                    <Pressable
                      style={styles.eyeBtn}
                      onPress={() => setShowCurrentPassword((value) => !value)}
                      hitSlop={8}
                      accessibilityLabel={showCurrentPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
                    >
                      <Ionicons
                        name={showCurrentPassword ? "eye-off" : "eye"}
                        size={20}
                        color={palette.muted}
                      />
                    </Pressable>
                  </View>

                  <Text style={sharedStyles.fieldLabel}>Nueva contraseña</Text>
                  <View style={styles.profilePasswordRow}>
                    <TextInput
                      style={[sharedStyles.input, styles.passwordInput]}
                      value={newPassword}
                      onChangeText={setNewPassword}
                      secureTextEntry={!showNewPassword}
                      placeholder="Déjala vacía para conservar la actual"
                      autoCapitalize="none"
                      autoComplete="new-password"
                      textContentType="none"
                      maxLength={128}
                    />
                    <Pressable
                      style={styles.eyeBtn}
                      onPress={() => setShowNewPassword((value) => !value)}
                      hitSlop={8}
                      accessibilityLabel={showNewPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
                    >
                      <Ionicons
                        name={showNewPassword ? "eye-off" : "eye"}
                        size={20}
                        color={palette.muted}
                      />
                    </Pressable>
                  </View>

                  <Text style={sharedStyles.fieldLabel}>Repetir nueva contraseña</Text>
                  <TextInput
                    style={sharedStyles.input}
                    value={repeatPassword}
                    onChangeText={setRepeatPassword}
                    secureTextEntry
                    placeholder="Repite la nueva contraseña"
                    autoCapitalize="none"
                    autoComplete="new-password"
                    textContentType="none"
                    maxLength={128}
                  />
                  <Text style={sharedStyles.hint}>
                    Mínimo 8 caracteres, una mayúscula y un símbolo.
                  </Text>

                  {!!profileError && <Text style={sharedStyles.errorText}>{profileError}</Text>}

                  <Pressable
                    style={[sharedStyles.saveButton, savingProfile && styles.disabled]}
                    onPress={saveProfile}
                    disabled={savingProfile}
                  >
                    {savingProfile ? (
                      <ActivityIndicator color="#fff" size="small" />
                    ) : (
                      <Text style={sharedStyles.saveButtonText}>Guardar cambios</Text>
                    )}
                  </Pressable>
                </>
              )}
            </>
          )}

          {section === "notifications" && (
            <>
              <Text style={styles.reasonHint}>
                {isBusiness
                  ? "Elige cómo quieres enterarte cuando un cliente reserva."
                  : "Elige cómo quieres enterarte cuando confirman o cancelan tu cita."}
              </Text>

              <View style={styles.prefList}>
                <PrefRow
                  icon="notifications-outline"
                  title="En la app"
                  description="Burbuja dentro de Melon"
                  value={notifyApp}
                  onChange={setNotifyApp}
                />
                <PrefRow
                  icon="mail-outline"
                  title="Por correo"
                  description={profileEmail || "Tu correo electrónico"}
                  value={notifyEmail}
                  onChange={setNotifyEmail}
                />
                <PrefRow
                  icon="chatbubble-outline"
                  title="Por SMS"
                  description={profilePhone || "Agrega tu teléfono en Mi perfil"}
                  value={notifySms}
                  onChange={setNotifySms}
                  last
                />
              </View>

              <Text style={styles.prefNote}>
                El correo y el SMS se enviarán cuando conectemos el proveedor de mensajería.
                Mientras tanto, los avisos llegan a la campana de la app.
              </Text>

              <Pressable
                style={[sharedStyles.saveButton, savingNotifications && styles.disabled]}
                onPress={saveNotifications}
                disabled={savingNotifications}
              >
                {savingNotifications ? (
                  <ActivityIndicator color="#fff" size="small" />
                ) : (
                  <Text style={sharedStyles.saveButtonText}>Guardar preferencias</Text>
                )}
              </Pressable>
            </>
          )}

          {section === "delete" && (
            <>
              <View style={styles.warningCard}>
                <Ionicons name="warning-outline" size={28} color={palette.danger} />
                <Text style={styles.warningTitle}>Acción permanente</Text>
                <Text style={styles.warningText}>
                  Se eliminarán tu cuenta, tu perfil, tus citas y tu historial. No podrás recuperarlos.
                </Text>
              </View>

              <Text style={sharedStyles.fieldLabel}>¿Por qué te vas?</Text>
              <Text style={styles.reasonHint}>
                Tu respuesta nos ayuda a mejorar. No se muestra a otros usuarios.
              </Text>
              <View style={styles.reasonList}>
                {DELETE_REASONS.map((item) => {
                  const active = item.key === reason;
                  return (
                    <Pressable
                      key={item.key}
                      style={[styles.reasonRow, active && styles.reasonRowActive]}
                      onPress={() => setReason(item.key)}
                    >
                      <Ionicons
                        name={active ? "radio-button-on" : "radio-button-off"}
                        size={18}
                        color={active ? palette.accentLink : palette.muted}
                      />
                      <Text style={[styles.reasonText, active && styles.reasonTextActive]}>
                        {item.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Text style={sharedStyles.fieldLabel}>Comentario (opcional)</Text>
              <TextInput
                style={[sharedStyles.input, styles.commentInput]}
                value={comment}
                onChangeText={setComment}
                placeholder="Cuéntanos qué podemos mejorar"
                multiline
                maxLength={300}
                autoComplete="off"
              />

              <Text style={sharedStyles.fieldLabel}>Confirma tu contraseña</Text>
              <View style={styles.passwordRow}>
                <TextInput
                  style={[sharedStyles.input, styles.passwordInput]}
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry={!showPassword}
                  placeholder="Tu contraseña actual"
                  autoCapitalize="none"
                  autoComplete="off"
                  textContentType="none"
                  maxLength={128}
                />
                <Pressable style={styles.eyeBtn} onPress={() => setShowPassword((v) => !v)} hitSlop={8}>
                  <Ionicons name={showPassword ? "eye-off" : "eye"} size={20} color={palette.muted} />
                </Pressable>
              </View>

              <Pressable
                style={[
                  styles.deleteBtn,
                  (deleting || !password.trim() || !reason) && styles.deleteBtnDisabled,
                ]}
                onPress={handleDeleteConfirm}
                disabled={deleting || !password.trim() || !reason}
              >
                {deleting ? (
                  <ActivityIndicator color="#fff" size="small" />
                ) : (
                  <>
                    <Ionicons name="trash-outline" size={18} color="#fff" />
                    <Text style={styles.deleteBtnText}>Eliminar cuenta definitivamente</Text>
                  </>
                )}
              </Pressable>

              <Pressable style={styles.cancelBtn} onPress={resetDeleteForm}>
                <Text style={styles.cancelBtnText}>Cancelar</Text>
              </Pressable>
            </>
          )}
        </ScrollView>
      </View>
    </View>
  );
}

type PrefRowProps = {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  description: string;
  value: boolean;
  onChange: (value: boolean) => void;
  last?: boolean;
};

function PrefRow({ icon, title, description, value, onChange, last }: PrefRowProps) {
  return (
    <View style={[styles.prefRow, last && styles.prefRowLast]}>
      <Ionicons name={icon} size={19} color={palette.accentLink} />
      <View style={{ flex: 1 }}>
        <Text style={styles.prefTitle}>{title}</Text>
        <Text style={styles.prefDesc} numberOfLines={1}>{description}</Text>
      </View>
      <Pressable
        style={[styles.toggle, value && styles.toggleOn]}
        onPress={() => onChange(!value)}
        accessibilityRole="switch"
        accessibilityState={{ checked: value }}
        hitSlop={6}
      >
        <View style={[styles.toggleKnob, value && styles.toggleKnobOn]} />
      </Pressable>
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
    zIndex: 9000,
    justifyContent: "flex-end",
  },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(0,0,0,0.45)" },
  overlayWide: { justifyContent: "center", alignItems: "center", padding: 24 },
  sheet: {
    backgroundColor: palette.card,
    borderTopLeftRadius: 14,
    borderTopRightRadius: 14,
    paddingHorizontal: 20,
    paddingBottom: 32,
    maxHeight: "85%",
  },
  sheetWide: {
    width: "100%",
    maxWidth: 460,
    borderRadius: 14,
    borderTopLeftRadius: 14,
    borderTopRightRadius: 14,
    paddingHorizontal: 24,
    paddingTop: 4,
    paddingBottom: 24,
    borderWidth: 1,
    borderColor: palette.border,
  },
  headerWide: { paddingVertical: 12 },
  handle: {
    width: 40,
    height: 4,
    backgroundColor: palette.border,
    borderRadius: 2,
    alignSelf: "center",
    marginTop: 12,
    marginBottom: 4,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: palette.border,
    marginBottom: 4,
  },
  title: { fontSize: 18, fontWeight: "800", color: palette.text },
  subtitle: { fontSize: 12, color: palette.muted, marginTop: 2 },
  content: { paddingTop: 12, paddingBottom: 8, gap: 2 },
  infoCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: palette.background,
    borderRadius: 12,
    padding: 14,
    marginBottom: 16,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: palette.accentSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { fontSize: 18, fontWeight: "600", color: palette.accentLink },
  email: { fontSize: 14, fontWeight: "600", color: palette.text },
  kind: { fontSize: 12, color: palette.muted, marginTop: 2 },
  profileName: { fontSize: 15, fontWeight: "700", color: palette.text },
  profileEmail: { fontSize: 12, color: palette.muted },
  kindChip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: palette.accentSoft,
  },
  kindChipText: { fontSize: 11, fontWeight: "600", color: palette.accentLink },
  profileHead: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 12 },
  profileLoading: { alignItems: "center", paddingVertical: 24 },
  profilePasswordRow: { flexDirection: "row", alignItems: "center" },
  disabled: { opacity: 0.6 },
  sectionLabel: {
    fontSize: 11,
    fontWeight: "700",
    color: palette.muted,
    letterSpacing: 0.8,
    marginTop: 18,
    marginBottom: 6,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 12,
    paddingHorizontal: 14,
    backgroundColor: palette.card,
    borderWidth: 1,
    borderColor: palette.border,
    borderBottomWidth: 0,
    borderTopLeftRadius: 10,
    borderTopRightRadius: 10,
  },
  rowLast: {
    borderBottomWidth: 1,
    borderTopLeftRadius: 0,
    borderTopRightRadius: 0,
    borderBottomLeftRadius: 10,
    borderBottomRightRadius: 10,
  },
  rowMiddle: { borderTopLeftRadius: 0, borderTopRightRadius: 0 },
  rowLeft: { flexDirection: "row", alignItems: "center", gap: 10 },
  rowRight: { flexDirection: "row", alignItems: "center", gap: 6 },
  rowText: { fontSize: 14, color: palette.text },
  rowValue: { fontSize: 12, color: palette.muted },
  prefList: {
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: 10,
    overflow: "hidden",
    marginTop: 6,
  },
  prefRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: palette.border,
    backgroundColor: palette.card,
  },
  prefRowLast: { borderBottomWidth: 0 },
  prefTitle: { fontSize: 14, fontWeight: "600", color: palette.text },
  prefDesc: { fontSize: 12, color: palette.muted, marginTop: 2 },
  prefNote: { fontSize: 12, color: palette.muted, lineHeight: 18, marginTop: 10, marginBottom: 14 },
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
  warningCard: {
    backgroundColor: "#fff5f5",
    borderWidth: 1,
    borderColor: "#fde8e8",
    borderRadius: 12,
    padding: 20,
    alignItems: "center",
    gap: 8,
    marginBottom: 20,
  },
  warningTitle: { fontSize: 16, fontWeight: "700", color: palette.danger },
  warningText: { fontSize: 13, color: palette.text, textAlign: "center", lineHeight: 20 },
  reasonHint: { fontSize: 12, color: palette.muted, marginTop: 2, marginBottom: 6 },
  reasonList: {
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: 10,
    overflow: "hidden",
  },
  reasonRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: palette.border,
  },
  reasonRowActive: { backgroundColor: palette.accentSoft },
  reasonText: { fontSize: 13, color: palette.text, flex: 1 },
  reasonTextActive: { color: palette.accentLink, fontWeight: "600" },
  commentInput: { minHeight: 64, textAlignVertical: "top" },
  passwordRow: { flexDirection: "row", alignItems: "center", marginBottom: 20 },
  passwordInput: {
    flex: 1,
    backgroundColor: "#fff",
    borderColor: "#d7ddea",
    minHeight: 44,
    borderTopRightRadius: 0,
    borderBottomRightRadius: 0,
  },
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
  deleteBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: palette.danger,
    borderRadius: 10,
    paddingVertical: 14,
    marginBottom: 10,
  },
  deleteBtnDisabled: { opacity: 0.5 },
  deleteBtnText: { color: "#fff", fontWeight: "700", fontSize: 14 },
  cancelBtn: { alignItems: "center", paddingVertical: 12 },
  cancelBtnText: { fontSize: 14, color: palette.muted },
});
