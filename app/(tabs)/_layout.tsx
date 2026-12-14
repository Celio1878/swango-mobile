import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { Tabs, useRouter } from "expo-router";
import type { ComponentProps } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, StyleSheet, View, type ColorValue } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { computeTabBarMetrics } from "../../src/lib/uiLayout";
import { useTheme } from "../../src/theme/ThemeContext";
import { RADII } from "../../src/theme/tokens";

type IconName = ComponentProps<typeof Ionicons>["name"];

function TabIcon({
  focused,
  activeName,
  inactiveName,
  activeColor,
  inactiveColor,
  pillBg,
  iconSize,
}: {
  focused: boolean;
  activeName: IconName;
  inactiveName: IconName;
  activeColor: string;
  inactiveColor: string;
  pillBg: string;
  iconSize: number;
}) {
  return (
    <View style={[styles.iconPill, focused && { backgroundColor: pillBg }]}>
      <Ionicons
        name={focused ? activeName : inactiveName}
        size={iconSize}
        color={focused ? activeColor : inactiveColor}
        style={styles.iconGlyph}
      />
    </View>
  );
}

export default function TabsLayout() {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const c = theme.colors;
  const metrics = computeTabBarMetrics(insets.bottom);

  const renderIcon =
    (activeName: IconName, inactiveName: IconName) =>
    ({ focused }: { focused: boolean; color: ColorValue; size: number }) => (
      <TabIcon
        focused={focused}
        activeName={activeName}
        inactiveName={inactiveName}
        activeColor={c.accentText}
        inactiveColor={c.textMuted}
        pillBg={c.accentSoft}
        iconSize={metrics.iconSize}
      />
    );

  return (
    <View style={{ flex: 1 }}>
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarHideOnKeyboard: true,
          tabBarAllowFontScaling: false,
          tabBarStyle: {
            backgroundColor: c.bgSurface,
            borderTopColor: c.borderSubtle,
            borderTopWidth: 1,
            height: metrics.tabBarHeight,
            paddingTop: metrics.paddingTop,
            paddingBottom: metrics.bottomInset,
          },
          tabBarItemStyle: { justifyContent: "center" },
          tabBarIconStyle: {
            width: metrics.iconWidth,
            height: metrics.iconHeight,
            marginBottom: metrics.iconMarginBottom,
          },
          tabBarActiveTintColor: c.accentText,
          tabBarInactiveTintColor: c.textMuted,
          tabBarLabelStyle: {
            fontSize: metrics.labelFontSize,
            lineHeight: metrics.labelLineHeight,
            fontWeight: "700",
            marginTop: 0,
            includeFontPadding: false,
          },
        }}
      >
        <Tabs.Screen
          name="index"
          options={{
            title: t("tabs.pulse"),
            tabBarIcon: renderIcon("pulse", "pulse-outline"),
          }}
        />
        <Tabs.Screen
          name="insights"
          options={{
            title: t("tabs.insights"),
            tabBarIcon: renderIcon("analytics", "analytics-outline"),
          }}
        />
        <Tabs.Screen
          name="control"
          options={{
            title: t("tabs.control"),
            tabBarIcon: renderIcon("wallet", "wallet-outline"),
          }}
        />
        <Tabs.Screen
          name="markets"
          options={{
            title: t("tabs.markets"),
            tabBarIcon: renderIcon("trending-up", "trending-up-outline"),
          }}
        />
      </Tabs>

      {/* Floating Quick-Action & AI Orb: Tap = Quick-Log, Long-Press = AI Command Dock */}
      <Pressable
        onPress={() => {
          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          router.push("/modals/quick-log");
        }}
        onLongPress={() => {
          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
          router.push("/modals/ai-command");
        }}
        accessibilityLabel="AI & Quick Action Orb"
        style={({ pressed }) => [
          styles.orbButton,
          {
            bottom: metrics.tabBarHeight - 24,
            backgroundColor: c.accent,
            borderColor: c.bgCanvas,
            transform: [{ scale: pressed ? 0.94 : 1 }],
          },
        ]}
      >
        <Ionicons name="add" size={28} color="#05090C" />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  iconPill: {
    width: 52,
    height: 30,
    borderRadius: RADII.full,
    alignItems: "center",
    justifyContent: "center",
  },
  iconGlyph: {
    lineHeight: 22,
    includeFontPadding: false,
    textAlign: "center",
  },
  orbButton: {
    position: "absolute",
    alignSelf: "center",
    width: 54,
    height: 54,
    borderRadius: 27,
    borderWidth: 3,
    alignItems: "center",
    justifyContent: "center",
    elevation: 8,
    shadowColor: "#10B981",
    shadowOpacity: 0.35,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
  },
});
