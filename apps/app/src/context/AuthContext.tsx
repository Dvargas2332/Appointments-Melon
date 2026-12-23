import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";
import { AuthUser, UserKind } from "../types";
import { api } from "../api/client";
import { decodeJwtPayload } from "../utils";

const STORAGE_TOKEN = "melon_access_v2";
const STORAGE_REFRESH = "melon_refresh_v2";
const LEGACY_KEYS = [
  "melon_token_v1",
  "melon_refresh_v1",
  "melon_terms_accepted_v1",
  "melon_profile_v1",
  "melon_activities_v1",
  "melon_notifications_v1",
  "melon_calendar_links_v1",
];
const secureOptions: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};

type AuthContextValue = {
  token: string | null;
  user: AuthUser | null;
  isLoading: boolean;
  login: (email: string, password: string, kind?: UserKind, remember?: boolean) => Promise<void>;
  loginWithTokens: (token: string, refreshToken?: string, remember?: boolean) => Promise<void>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<boolean>;
  refreshUser: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

async function canUseSecureStore() {
  return Platform.OS !== "web" && (await SecureStore.isAvailableAsync());
}

async function readSecure(key: string) {
  return (await canUseSecureStore()) ? SecureStore.getItemAsync(key, secureOptions) : null;
}

async function writeSecure(key: string, value: string) {
  if (await canUseSecureStore()) await SecureStore.setItemAsync(key, value, secureOptions);
}

async function deleteSecure(key: string) {
  if (await canUseSecureStore()) await SecureStore.deleteItemAsync(key, secureOptions);
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const tokenRef = useRef<string | null>(null);
  const userRef = useRef<AuthUser | null>(null);
  const refreshTokenRef = useRef<string | null>(null);
  const rememberRef = useRef(true);
  const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const refreshPromiseRef = useRef<Promise<boolean> | null>(null);

  const setCurrentUser = useCallback((next: AuthUser | null) => {
    userRef.current = next;
    setUser(next);
  }, []);

  const setCurrentToken = useCallback((next: string | null) => {
    tokenRef.current = next;
    setToken(next);
  }, []);

  const clearRefreshTimer = useCallback(() => {
    if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
    refreshTimerRef.current = null;
  }, []);

  const persistTokens = useCallback(async (accessToken: string, refreshToken?: string, remember = true) => {
    try {
      if (remember) {
        await writeSecure(STORAGE_TOKEN, accessToken);
        if (refreshToken) await writeSecure(STORAGE_REFRESH, refreshToken);
        else await deleteSecure(STORAGE_REFRESH);
      } else {
        await Promise.all([deleteSecure(STORAGE_TOKEN), deleteSecure(STORAGE_REFRESH)]);
      }
    } catch (error) {
      await Promise.allSettled([deleteSecure(STORAGE_TOKEN), deleteSecure(STORAGE_REFRESH)]);
      throw error;
    }
    rememberRef.current = remember;
    refreshTokenRef.current = refreshToken ?? null;
    setCurrentToken(accessToken);
  }, [setCurrentToken]);

  const hydrateUser = useCallback(async (accessToken: string) => {
    const data = await api.users.me(accessToken);
    if (data?.kind !== "client" && data?.kind !== "business") throw new Error("Perfil invalido");
    setCurrentUser({
      id: data.id,
      email: data.email,
      kind: data.kind,
      role: typeof data.role === "string" ? data.role : null,
      name: typeof data.name === "string" ? data.name : null,
      phone: typeof data.phone === "string" ? data.phone : null,
    });
  }, [setCurrentUser]);

  const clearLocalData = useCallback(async () => {
    const userId = userRef.current?.id;
    const keys = [
      ...LEGACY_KEYS,
      ...(userId ? [`melon_activities_v2_${userId}`, `melon_calendar_links_v2_${userId}`] : []),
    ];
    clearRefreshTimer();
    setCurrentToken(null);
    setCurrentUser(null);
    refreshTokenRef.current = null;
    refreshPromiseRef.current = null;
    await Promise.all([
      deleteSecure(STORAGE_TOKEN),
      deleteSecure(STORAGE_REFRESH),
      AsyncStorage.multiRemove(keys),
    ]);
  }, [clearRefreshTimer, setCurrentToken, setCurrentUser]);

  const logout = useCallback(async () => {
    const accessToken = tokenRef.current;
    try {
      await clearLocalData();
    } finally {
      if (accessToken) {
        try { await api.auth.logout(accessToken); } catch { /* Local logout remains effective offline. */ }
      }
    }
  }, [clearLocalData]);

  const refreshSession = useCallback(async (): Promise<boolean> => {
    if (refreshPromiseRef.current) return refreshPromiseRef.current;
    const operation = (async () => {
      try {
        const refreshToken = refreshTokenRef.current || await readSecure(STORAGE_REFRESH);
        if (!refreshToken) return false;
        const result = await api.auth.refresh(refreshToken);
        await persistTokens(result.token, result.refreshToken, rememberRef.current);
        await hydrateUser(result.token);
        return true;
      } catch {
        await clearLocalData();
        return false;
      }
    })();
    refreshPromiseRef.current = operation;
    try {
      return await operation;
    } finally {
      if (refreshPromiseRef.current === operation) refreshPromiseRef.current = null;
    }
  }, [clearLocalData, hydrateUser, persistTokens]);

  useEffect(() => {
    clearRefreshTimer();
    if (!token) return;
    const expiresAt = Number(decodeJwtPayload(token)?.exp || 0) * 1000;
    if (!expiresAt) return;
    const delay = Math.max(0, Math.min(expiresAt - Date.now() - 60_000, 2_000_000_000));
    refreshTimerRef.current = setTimeout(() => void refreshSession(), delay);
    return clearRefreshTimer;
  }, [clearRefreshTimer, refreshSession, token]);

  const loginWithTokens = useCallback(async (accessToken: string, refreshToken?: string, remember = true) => {
    try {
      await persistTokens(accessToken, refreshToken, remember);
      await hydrateUser(accessToken);
    } catch (error) {
      try { await clearLocalData(); } catch { /* Preserve the authentication error. */ }
      throw error;
    }
  }, [clearLocalData, hydrateUser, persistTokens]);

  const login = useCallback(async (email: string, password: string, kind?: UserKind, remember = true) => {
    const result = await api.auth.login(email.trim().toLowerCase(), password, kind);
    await loginWithTokens(result.token, result.refreshToken, remember);
  }, [loginWithTokens]);

  const refreshUser = useCallback(async () => {
    if (tokenRef.current) await hydrateUser(tokenRef.current);
  }, [hydrateUser]);

  useEffect(() => {
    (async () => {
      try {
        await AsyncStorage.multiRemove(["melon_token_v1", "melon_refresh_v1"]);
        const [storedToken, storedRefresh] = await Promise.all([
          readSecure(STORAGE_TOKEN),
          readSecure(STORAGE_REFRESH),
        ]);
        if (!storedToken) return;
        setCurrentToken(storedToken);
        refreshTokenRef.current = storedRefresh;
        try {
          await hydrateUser(storedToken);
        } catch {
          if (!(await refreshSession())) await clearLocalData();
        }
      } catch {
        await clearLocalData();
      } finally {
        setIsLoading(false);
      }
    })();
  }, [clearLocalData, hydrateUser, refreshSession, setCurrentToken]);

  return (
    <AuthContext.Provider value={{ token, user, isLoading, login, loginWithTokens, logout, refreshSession, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider");
  return context;
}
