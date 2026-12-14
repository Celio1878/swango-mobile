import React from "react";
import { View, type ViewProps } from "react-native";
import { useTheme } from "../../theme/ThemeContext";
import { RADII, SPACING } from "../../theme/tokens";

export interface CardProps extends ViewProps {
  variant?: "surface" | "elevated" | "accent" | "warning" | "danger";
  padding?: number;
}

export function Card({
  variant = "surface",
  padding = SPACING.lg,
  style,
  children,
  ...rest
}: CardProps) {
  const { theme } = useTheme();
  const c = theme.colors;

  const bgMap = {
    surface: c.bgSurface,
    elevated: c.bgElevated,
    accent: c.accentSoft,
    warning: c.amberSoft,
    danger: c.roseSoft,
  } as const;

  const borderMap = {
    surface: c.borderSubtle,
    elevated: c.borderStrong,
    accent: c.accent,
    warning: c.amber,
    danger: c.rose,
  } as const;

  return (
    <View
      {...rest}
      style={[
        {
          backgroundColor: bgMap[variant],
          borderColor: borderMap[variant],
          borderWidth: 1,
          borderRadius: RADII.lg,
          padding,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}
