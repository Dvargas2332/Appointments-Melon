import React, { useCallback, useEffect, useState } from "react";
import { View, Text, Pressable, ScrollView, StyleSheet, ActivityIndicator } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "../context/AuthContext";
import { MelonLogo } from "../components/MelonLogo";
import { ClientHomeScreen } from "./ClientHomeScreen";
import { ClientAgendaScreen } from "./ClientAgendaScreen";
import { BusinessScreen } from "./BusinessScreen";
import { AccountScreen } from "./AccountScreen";
import { InfoScreen } from "./InfoScreen";
import { BookingSheet } from "./BookingSheet";
import { NotificationSheet } from "./NotificationSheet";
import { sharedStyles, palette } from "../styles/theme";
import { resolveTimezone } from "../utils";
import { api, BusinessRecord } from "../api/client";

type ClientTab = "home" | "agenda";

export function MainApp() {
  const { user, token, isLoading } = useAuth();
  const [clientTab, setClientTab] = useState<ClientTab>("home");
  const [showAccount, setShowAccount] = useState(false);
  const [showInfo, setShowInfo] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [accountSection, setAccountSection] = useState<"main" | "delete">("main");
  const [editBusinessRequest, setEditBusinessRequest] = useState(0);
  const [bookingBusiness, setBookingBusiness] = useState<BusinessRecord | null>(null);
  const currentZone = resolveTimezone();

  const isClient = user?.kind === "client";
  const isBusiness = user?.kind === "business";

  const refreshUnread = useCallback(async () => {
    if (!token) return;
    try {
      const res = await api.notifications.unreadCount(token);
      setUnreadCount(res.count);
    } catch {
      // El contador se reintenta en el siguiente ciclo.
    }
  }, [token]);

  useEffect(() => {
    if (!token) return;
    refreshUnread();
    const timer = setInterval(refreshUnread, 30000);
    return () => clearInterval(timer);
  }, [refreshUnread, token]);

  if (isLoading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={palette.accent} />
      </View>
    );
  }

  const openAccount = (section: "main" | "delete" = "main") => {
    setAccountSection(section);
    setShowAccount(true);
  };

  const headerActions = (
    <View style={styles.headerActions}>
      <Pressable
        style={styles.iconButton}
        onPress={() => setShowInfo(true)}
        accessibilityLabel="Ayuda e información"
      >
        <Ionicons name="information-circle-outline" size={21} color={palette.accentLink} />
      </Pressable>
      <Pressable
        style={styles.iconButton}
        onPress={() => setShowNotifications(true)}
        accessibilityLabel={
          unreadCount > 0 ? `Notificaciones, ${unreadCount} sin leer` : "Notificaciones"
        }
      >
        <Ionicons name="notifications-outline" size={21} color={palette.accentLink} />
        {unreadCount > 0 && (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{unreadCount > 9 ? "9+" : unreadCount}</Text>
          </View>
        )}
      </Pressable>
      <Pressable
        style={styles.iconButton}
        onPress={() => openAccount("main")}
        accessibilityLabel="Ajustes"
      >
        <Ionicons name="settings-outline" size={20} color={palette.accentLink} />
      </Pressable>
    </View>
  );

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaView style={sharedStyles.safe}>
        <StatusBar style="dark" />
        <ScrollView
          contentContainerStyle={sharedStyles.container}
          nestedScrollEnabled
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.topBar}>
            <View style={styles.brandTitleRow}>
              <MelonLogo size={30} />
              <Text style={styles.brandTitle}>Melon</Text>
            </View>
            {headerActions}
          </View>

          <View style={styles.pageHeader}>
            <Text style={sharedStyles.title}>{isBusiness ? "Panel de negocio" : "Mi agenda"}</Text>
            <Text style={styles.pageSubtitle} numberOfLines={1}>
              {user?.name || user?.email}
            </Text>
          </View>

          {isClient && (
            <View style={sharedStyles.tabRow}>
              {(["home", "agenda"] as ClientTab[]).map((tab) => (
                <Pressable
                  key={tab}
                  style={[sharedStyles.tabButton, clientTab === tab && sharedStyles.tabButtonActive]}
                  onPress={() => setClientTab(tab)}
                >
                  <Text style={[sharedStyles.tabText, clientTab === tab && sharedStyles.tabTextActive]}>
                    {tab === "home" ? "Reservar" : "Mis citas"}
                  </Text>
                </Pressable>
              ))}
            </View>
          )}

          {isClient && clientTab === "home" && (
            <ClientHomeScreen onBookBusiness={setBookingBusiness} />
          )}
          {isClient && clientTab === "agenda" && (
            <ClientAgendaScreen currentZone={currentZone} onOpenPreview={() => undefined} />
          )}
          {isBusiness && <BusinessScreen editProfileRequest={editBusinessRequest} />}
        </ScrollView>
      </SafeAreaView>

      {bookingBusiness && (
        <BookingSheet
          business={bookingBusiness}
          onClose={() => setBookingBusiness(null)}
          onBooked={() => {
            setBookingBusiness(null);
            setClientTab("agenda");
          }}
        />
      )}

      {showAccount && (
        <AccountScreen
          initialSection={accountSection}
          onClose={() => setShowAccount(false)}
          onEditBusiness={
            isBusiness
              ? () => {
                  setShowAccount(false);
                  setEditBusinessRequest((value) => value + 1);
                }
              : undefined
          }
        />
      )}

      {showInfo && (
        <InfoScreen
          onClose={() => setShowInfo(false)}
          onRequestDelete={() => {
            setShowInfo(false);
            openAccount("delete");
          }}
        />
      )}

      {showNotifications && token && (
        <NotificationSheet
          token={token}
          onClose={() => setShowNotifications(false)}
          onRead={refreshUnread}
        />
      )}
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  loadingContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: palette.background,
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  brandTitleRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  brandTitle: { fontSize: 20, fontWeight: "700", color: palette.text, letterSpacing: -0.3 },
  headerActions: { flexDirection: "row", alignItems: "center", gap: 14 },
  iconButton: { padding: 2 },
  badge: {
    position: "absolute",
    top: -2,
    right: -6,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: palette.danger,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 3,
    borderWidth: 1.5,
    borderColor: palette.background,
  },
  badgeText: { fontSize: 9, fontWeight: "700", color: "#fff" },
  pageHeader: { gap: 1, marginTop: -4 },
  pageSubtitle: { fontSize: 15, color: palette.muted },
});
