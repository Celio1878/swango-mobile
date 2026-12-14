import React from "react";
import { Text, type TextProps } from "react-native";
import { useAuth } from "../../auth/AuthProvider";
import { formatBrl } from "../../lib/formatters";
import { useTheme } from "../../theme/ThemeContext";

export interface MoneyTextProps extends TextProps {
  value: number;
  prefix?: string;
  forceUnmasked?: boolean;
}

export function MoneyText({
  value,
  prefix = "",
  forceUnmasked = false,
  style,
  ...rest
}: MoneyTextProps) {
  const { isPrivacyVeiled } = useAuth();
  const { theme } = useTheme();
  const formatted = formatBrl(value, !forceUnmasked && isPrivacyVeiled);

  return (
    <Text
      {...rest}
      style={[
        {
          color: theme.colors.textPrimary,
          fontVariant: ["tabular-nums"],
        },
        style,
      ]}
    >
      {prefix}
      {formatted}
    </Text>
  );
}
