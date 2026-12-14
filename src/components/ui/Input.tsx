import React from "react";
import { Text, TextInput, type TextInputProps, View } from "react-native";
import { useTheme } from "../../theme/ThemeContext";
import { RADII } from "../../theme/tokens";

export interface InputProps extends TextInputProps {
  label?: string;
}

export function Input({ label, style, ...rest }: InputProps) {
  const { theme } = useTheme();
  const c = theme.colors;

  return (
    <View style={{ gap: 6 }}>
      {label ? (
        <Text style={{ fontSize: 12, fontWeight: "600", color: c.textSecondary }}>{label}</Text>
      ) : null}
      <TextInput
        placeholderTextColor={c.textMuted}
        {...rest}
        style={[
          {
            height: 46,
            borderRadius: RADII.md,
            borderWidth: 1,
            borderColor: c.borderStrong,
            backgroundColor: c.bgInput,
            color: c.textPrimary,
            paddingHorizontal: 14,
            fontSize: 15,
          },
          style,
        ]}
      />
    </View>
  );
}
