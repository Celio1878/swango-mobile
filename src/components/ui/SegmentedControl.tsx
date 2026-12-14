import * as Haptics from "expo-haptics";
import React from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useTheme } from "../../theme/ThemeContext";
import { RADII } from "../../theme/tokens";

export interface SegmentOption<T extends string> {
  key: T;
  label: string;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
}: {
  options: SegmentOption<T>[];
  value: T;
  onChange: (next: T) => void;
}) {
  const { theme } = useTheme();
  const c = theme.colors;

  return (
    <View
      style={{
        backgroundColor: c.bgSurface,
        borderColor: c.borderSubtle,
        borderWidth: 1,
        borderRadius: RADII.md,
        padding: 4,
      }}
    >
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 4 }}>
        {options.map((opt) => {
          const active = opt.key === value;
          return (
            <Pressable
              key={opt.key}
              onPress={() => {
                void Haptics.selectionAsync();
                onChange(opt.key);
              }}
              style={{
                paddingHorizontal: 14,
                paddingVertical: 8,
                borderRadius: RADII.sm,
                backgroundColor: active ? c.accent : "transparent",
              }}
            >
              <Text
                style={{
                  fontSize: 12,
                  fontWeight: "700",
                  color: active ? "#05090C" : c.textSecondary,
                }}
              >
                {opt.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}
