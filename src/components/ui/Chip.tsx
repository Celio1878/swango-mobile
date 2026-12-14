import React from "react";
import { Pressable, Text } from "react-native";
import { useTheme } from "../../theme/ThemeContext";
import { RADII } from "../../theme/tokens";

export function Chip({
  label,
  selected = false,
  onPress,
}: {
  label: string;
  selected?: boolean;
  onPress?: () => void;
}) {
  const { theme } = useTheme();
  const c = theme.colors;

  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={{
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: RADII.full,
        backgroundColor: selected ? c.accent : c.bgElevated,
        borderColor: selected ? c.accent : c.borderSubtle,
        borderWidth: 1,
      }}
    >
      <Text
        style={{
          color: selected ? "#05090C" : c.textSecondary,
          fontSize: 12,
          fontWeight: "700",
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}
