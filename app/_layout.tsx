import { Ionicons } from "@expo/vector-icons";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BlurView } from "expo-blur";
import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import React, { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { KeyboardProvider } from "react-native-keyboard-controller";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { AuthProvider, useAuth } from "../src/auth/AuthProvider";
import { Button } from "../src/components/ui";
import { AiProvider } from "../src/context/AiContext";
import { VaultProvider } from "../src/context/VaultContext";
import i18n from "../src/i18n";
import { ThemeProvider, useTheme } from "../src/theme/ThemeContext";

void SplashScreen.preventAutoHideAsync();

function AppShell() {
  const { theme, isDark } = useTheme();
  const { isLocked, isAppBlurred, unlockWithBiometrics } = useAuth();
  const [lang, setLang] = useState<"en" | "pt">(i18n.language?.startsWith("pt") ? "pt" : "en");

  useEffect(() => {
    const onLangChange = (next: string) => {
      setLang(next.startsWith("pt") ? "pt" : "en");
    };
    i18n.on("languageChanged", onLangChange);
    return () => {
      i18n.off("languageChanged", onLangChange);
    };
  }, []);

  return (
    <VaultProvider lang={lang}>
      <AiProvider lang={lang}>
        <StatusBar style={isDark ? "light" : "dark"} />
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: theme.colors.bgCanvas },
          }}
        >
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="hub" options={{ presentation: "card" }} />
          <Stack.Screen name="modals/quick-log" options={{ presentation: "modal" }} />
          <Stack.Screen name="modals/can-i-buy" options={{ presentation: "modal" }} />
          <Stack.Screen name="modals/ai-command" options={{ presentation: "transparentModal", animation: "fade" }} />
          <Stack.Screen name="modals/ai-copilot" options={{ presentation: "modal" }} />
          <Stack.Screen name="modals/ai-models" options={{ presentation: "modal" }} />
          <Stack.Screen name="modals/ai-receipt" options={{ presentation: "modal" }} />
          <Stack.Screen name="modals/import-hub" options={{ presentation: "modal" }} />
          <Stack.Screen name="modals/market-reload" options={{ presentation: "modal" }} />
          <Stack.Screen name="modals/qr-scanner" options={{ presentation: "modal" }} />
          <Stack.Screen name="share/[token]" options={{ presentation: "card" }} />
        </Stack>

      {(isLocked || isAppBlurred) && (
        <BlurView
          intensity={90}
          tint={isDark ? "dark" : "light"}
          style={[
            StyleSheet.absoluteFill,
            {
              alignItems: "center",
              justifyContent: "center",
              padding: 24,
              backgroundColor: isDark ? "rgba(5,9,12,0.85)" : "rgba(245,247,249,0.85)",
              zIndex: 999,
            },
          ]}
        >
          {isLocked ? (
            <View style={{ alignItems: "center", gap: 14, maxWidth: 300 }}>
              <Ionicons name="lock-closed" size={44} color={theme.colors.accent} />
              <Text style={{ fontSize: 20, fontWeight: "800", color: theme.colors.textPrimary }}>
                {lang === "pt" ? "SwanGo Bloqueado" : "SwanGo Locked"}
              </Text>
              <Text style={{ fontSize: 13, color: theme.colors.textMuted, textAlign: "center" }}>
                {lang === "pt"
                  ? "Use sua biometria para acessar seus saldos e análises."
                  : "Authenticate with biometrics to access your balances and insights."}
              </Text>
              <Button
                title={lang === "pt" ? "Desbloquear" : "Unlock"}
                onPress={() => void unlockWithBiometrics()}
              />
            </View>
          ) : null}
        </BlurView>
      )}
      </AiProvider>
    </VaultProvider>
  );
}

export default function RootLayout() {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { retry: 1, staleTime: 60_000 },
        },
      })
  );

  const [fontsLoaded] = useFonts({
    ...Ionicons.font,
  });

  useEffect(() => {
    if (fontsLoaded) {
      void SplashScreen.hideAsync();
    }
  }, [fontsLoaded]);

  if (!fontsLoaded) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <KeyboardProvider>
          <QueryClientProvider client={queryClient}>
            <ThemeProvider>
              <AuthProvider>
                <AppShell />
              </AuthProvider>
            </ThemeProvider>
          </QueryClientProvider>
        </KeyboardProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
