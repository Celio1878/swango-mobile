import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React from "react";
import { Pressable, Text, View } from "react-native";
import { useAuth } from "../../auth/AuthProvider";
import { useTheme } from "../../theme/ThemeContext";
import { RADII } from "../../theme/tokens";

export function ScreenHeader({
  title,
  subtitle,
  rightSlot,
  hideGlobalShortcuts = false,
}: {
  title: string;
  subtitle?: string;
  rightSlot?: React.ReactNode;
  hideGlobalShortcuts?: boolean;
}) {
  const { isPrivacyVeiled, togglePrivacyVeil } = useAuth();
  const { theme } = useTheme();
  const router = useRouter();
  const c = theme.colors;

  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        paddingBottom: 12,
      }}
    >
      <View style={{ flex: 1, paddingRight: 10 }}>
        <Text style={{ fontSize: 22, fontWeight: "800", color: c.textPrimary }} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={{ fontSize: 12, color: c.textMuted, marginTop: 2 }} numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>

      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        {rightSlot}
        {!hideGlobalShortcuts && (
          <>
            <Pressable
              onPress={() => router.push("/modals/ai-copilot")}
              accessibilityLabel="Ask SwanGo AI"
              style={{
                width: 36,
                height: 36,
                borderRadius: RADII.full,
                backgroundColor: c.cyanSoft,
                borderColor: c.cyan,
                borderWidth: 1,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Ionicons name="sparkles" size={17} color={c.cyan} />
            </Pressable>
            <Pressable
              onPress={() => router.push("/hub")}
              accessibilityLabel="Open Hub & AI Models"
              style={{
                width: 36,
                height: 36,
                borderRadius: RADII.full,
                backgroundColor: c.bgSurface,
                borderColor: c.borderSubtle,
                borderWidth: 1,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Ionicons name="grid-outline" size={17} color={c.textSecondary} />
            </Pressable>
          </>
        )}
        <Pressable
          onPress={togglePrivacyVeil}
          accessibilityLabel="Toggle Privacy Veil"
          style={{
            width: 36,
            height: 36,
            borderRadius: RADII.full,
            backgroundColor: isPrivacyVeiled ? c.amberSoft : c.bgSurface,
            borderColor: isPrivacyVeiled ? c.amber : c.borderSubtle,
            borderWidth: 1,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Ionicons
            name={isPrivacyVeiled ? "eye-off" : "eye-outline"}
            size={17}
            color={isPrivacyVeiled ? c.amber : c.textSecondary}
          />
        </Pressable>
      </View>
    </View>
  );
}
