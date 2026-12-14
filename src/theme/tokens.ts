export type ThemePreference = "dark" | "light" | "system";
export type ResolvedThemeMode = "dark" | "light";

export interface ThemeColors {
  bgCanvas: string;
  bgSurface: string;
  bgElevated: string;
  bgInput: string;
  borderSubtle: string;
  borderStrong: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  accent: string;
  accentText: string;
  accentSoft: string;
  cyan: string;
  cyanSoft: string;
  amber: string;
  amberSoft: string;
  rose: string;
  roseSoft: string;
  white: string;
  orbTrack: string;
}

export interface AppTheme {
  mode: ResolvedThemeMode;
  colors: ThemeColors;
}

export const RADII = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  full: 999,
} as const;

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
} as const;

export const DARK_COLORS: ThemeColors = {
  bgCanvas: "#05090C",
  bgSurface: "#0B1218",
  bgElevated: "#121C24",
  bgInput: "#0E161D",
  borderSubtle: "#1D2C38",
  borderStrong: "#2E4354",
  textPrimary: "#F8FAFC",
  textSecondary: "#CBD5E1",
  textMuted: "#8294A6",
  accent: "#10B981",
  accentText: "#34D399",
  accentSoft: "#0E2E26",
  cyan: "#06B6D4",
  cyanSoft: "#0B2933",
  amber: "#F59E0B",
  amberSoft: "#33250B",
  rose: "#F43F5E",
  roseSoft: "#35101A",
  white: "#FFFFFF",
  orbTrack: "#18242E",
};

export const LIGHT_COLORS: ThemeColors = {
  bgCanvas: "#F5F7F9",
  bgSurface: "#FFFFFF",
  bgElevated: "#EDF2F6",
  bgInput: "#F8FAFC",
  borderSubtle: "#DCE4EC",
  borderStrong: "#BAC7D4",
  textPrimary: "#0B1218",
  textSecondary: "#334155",
  textMuted: "#64748B",
  accent: "#059669",
  accentText: "#047857",
  accentSoft: "#D1FAE5",
  cyan: "#0891B2",
  cyanSoft: "#CFFAFE",
  amber: "#D97706",
  amberSoft: "#FEF3C7",
  rose: "#E11D48",
  roseSoft: "#FFE4E6",
  white: "#FFFFFF",
  orbTrack: "#E2E8F0",
};

export function resolveTheme(
  preference: ThemePreference,
  systemScheme: "light" | "dark" | null | undefined
): AppTheme {
  const mode: ResolvedThemeMode =
    preference === "system" ? (systemScheme === "light" ? "light" : "dark") : preference;
  return {
    mode,
    colors: mode === "dark" ? DARK_COLORS : LIGHT_COLORS,
  };
}
