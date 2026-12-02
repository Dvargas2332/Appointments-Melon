import React, { useEffect, useState } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import * as WebBrowser from "expo-web-browser";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { LoginScreen } from "./screens/LoginScreen";
import { MainApp } from "./screens/MainApp";
import { PublicDirectoryScreen } from "./screens/PublicDirectoryScreen";
import { OverlayHost } from "./components/OverlayHost";

WebBrowser.maybeCompleteAuthSession();

function RootNavigator() {
  const { token, isLoading } = useAuth();
  const [showLogin, setShowLogin] = useState(false);

  useEffect(() => {
    if (token) setShowLogin(false);
  }, [token]);

  if (isLoading) return null;
  if (token) return <MainApp />;

  return showLogin ? (
    <LoginScreen onBack={() => setShowLogin(false)} />
  ) : (
    <PublicDirectoryScreen onLogin={() => setShowLogin(true)} />
  );
}

export default function App() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <AuthProvider>
          <RootNavigator />
        </AuthProvider>
        <OverlayHost />
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
