import * as SecureStore from "expo-secure-store";
import * as SystemUI from "expo-system-ui";
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useColorScheme } from "react-native";
import { type AppTheme, type ResolvedThemeMode, type ThemePreference, resolveTheme } from "./tokens";

const THEME_PREF_KEY = "swango.theme.preference";

interface ThemeContextValue {
  theme: AppTheme;
  preference: ThemePreference;
  resolvedMode: ResolvedThemeMode;
  isDark: boolean;
  setPreference: (pref: ThemePreference) => Promise<void>;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useColorScheme();
  const [preference, setPreferenceState] = useState<ThemePreference>("dark");

  useEffect(() => {
    let mounted = true;
    void SecureStore.getItemAsync(THEME_PREF_KEY)
      .then((saved) => {
        if (mounted && (saved === "dark" || saved === "light" || saved === "system")) {
          setPreferenceState(saved);
        }
      })
      .catch(() => undefined);
    return () => {
      mounted = false;
    };
  }, []);

  const theme = useMemo(() => resolveTheme(preference, systemScheme), [preference, systemScheme]);

  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(theme.colors.bgCanvas).catch(() => undefined);
  }, [theme.colors.bgCanvas]);

  const setPreference = useCallback(async (pref: ThemePreference) => {
    setPreferenceState(pref);
    await SecureStore.setItemAsync(THEME_PREF_KEY, pref).catch(() => undefined);
  }, []);

  const value = useMemo<ThemeContextValue>(
    () => ({
      theme,
      preference,
      resolvedMode: theme.mode,
      isDark: theme.mode === "dark",
      setPreference,
    }),
    [preference, setPreference, theme]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used inside ThemeProvider");
  return ctx;
}
