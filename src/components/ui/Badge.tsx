import React from "react";
import { Text, View } from "react-native";
import type { FinanceTrafficLight } from "../../engines/types";
import { useTheme } from "../../theme/ThemeContext";
import { RADII } from "../../theme/tokens";

export function Badge({
  label,
  tone = "neutral",
}: {
  label: string;
  tone?: "neutral" | "accent" | "cyan" | "amber" | "rose";
}) {
  const { theme } = useTheme();
  const c = theme.colors;

  const bg =
    tone === "accent"
      ? c.accentSoft
      : tone === "cyan"
        ? c.cyanSoft
        : tone === "amber"
          ? c.amberSoft
          : tone === "rose"
            ? c.roseSoft
            : c.bgElevated;
  const fg =
    tone === "accent"
      ? c.accentText
      : tone === "cyan"
        ? c.cyan
        : tone === "amber"
          ? c.amber
          : tone === "rose"
            ? c.rose
            : c.textSecondary;

  return (
    <View
      style={{
        paddingHorizontal: 9,
        paddingVertical: 4,
        borderRadius: RADII.full,
        backgroundColor: bg,
        borderWidth: 1,
        borderColor: fg,
        alignSelf: "flex-start",
      }}
    >
      <Text style={{ fontSize: 10, fontWeight: "800", color: fg, letterSpacing: 0.4 }}>
        {label}
      </Text>
    </View>
  );
}

export function TrafficLightPill({
  light,
  label,
}: {
  light: FinanceTrafficLight;
  label: string;
}) {
  const tone = light === "GREEN" ? "accent" : light === "YELLOW" ? "amber" : "rose";
  return <Badge label={label} tone={tone} />;
}
