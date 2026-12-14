import * as Haptics from "expo-haptics";
import React from "react";
import { ActivityIndicator, Pressable, Text, type ViewStyle } from "react-native";
import { useTheme } from "../../theme/ThemeContext";
import { RADII } from "../../theme/tokens";

export interface ButtonProps {
  title: string;
  onPress: () => void;
  variant?: "primary" | "secondary" | "outline" | "danger" | "ghost";
  disabled?: boolean;
  loading?: boolean;
  compact?: boolean;
  style?: ViewStyle;
}

export function Button({
  title,
  onPress,
  variant = "primary",
  disabled = false,
  loading = false,
  compact = false,
  style,
}: ButtonProps) {
  const { theme } = useTheme();
  const c = theme.colors;

  const bg =
    variant === "primary"
      ? c.accent
      : variant === "secondary"
        ? c.accentSoft
        : variant === "danger"
          ? c.rose
          : variant === "outline"
            ? c.bgSurface
            : "transparent";

  const borderColor =
    variant === "outline"
      ? c.borderStrong
      : variant === "secondary"
        ? c.accent
        : "transparent";

  const textColor =
    variant === "primary"
      ? "#05090C"
      : variant === "danger"
        ? c.white
        : variant === "secondary"
          ? c.accentText
          : c.textPrimary;

  return (
    <Pressable
      disabled={disabled || loading}
      onPress={() => {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        onPress();
      }}
      style={({ pressed }) => [
        {
          height: compact ? 38 : 46,
          paddingHorizontal: compact ? 14 : 18,
          borderRadius: RADII.md,
          backgroundColor: bg,
          borderColor,
          borderWidth: borderColor === "transparent" ? 0 : 1,
          alignItems: "center",
          justifyContent: "center",
          flexDirection: "row",
          opacity: disabled ? 0.45 : pressed ? 0.82 : 1,
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={textColor} />
      ) : (
        <Text
          style={{
            color: textColor,
            fontSize: compact ? 13 : 14,
            fontWeight: "700",
          }}
        >
          {title}
        </Text>
      )}
    </Pressable>
  );
}
