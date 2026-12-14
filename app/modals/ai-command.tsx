import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import React from "react";
import { useTranslation } from "react-i18next";
import { Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAi } from "../../src/context/AiContext";
import { useTheme } from "../../src/theme/ThemeContext";
import { RADII } from "../../src/theme/tokens";

export default function AiCommandModal() {
  const { t, i18n } = useTranslation();
  const { theme } = useTheme();
  const c = theme.colors;
  const insets = useSafeAreaInsets();
  const lang: "en" | "pt" = i18n.language?.startsWith("pt") ? "pt" : "en";
  const { activeProviderLabel } = useAi();

  const actions = [
    {
      icon: "sparkles" as const,
      title: t("ai.askCopilot"),
      sub: `${activeProviderLabel} · ${t("ai.copilotSubtitle")}`,
      color: c.cyan,
      route: "/modals/ai-copilot" as const,
    },
    {
      icon: "receipt-outline" as const,
      title: t("ai.scanReceipt"),
      sub: lang === "pt" ? "Ler cupom offline no aparelho -> Lançamento" : "Offline on-device receipt scan -> Quick-Log",
      color: c.accent,
      route: "/modals/ai-receipt" as const,
    },
    {
      icon: "shield-checkmark-outline" as const,
      title: t("pulse.canIBuyBtn"),
      sub: lang === "pt" ? "PIX com desconto vs Parcelado CDI Líquido" : "Cash discount vs Installments CDI NPV",
      color: c.amber,
      route: "/modals/can-i-buy" as const,
    },
    {
      icon: "qr-code-outline" as const,
      title: t("hub.scanQr"),
      sub: lang === "pt" ? "QR PIX EMV, Boleto 47 dígitos ou Share" : "PIX EMV, 47-digit Boleto, or Share link",
      color: c.textPrimary,
      route: "/modals/qr-scanner" as const,
    },
  ];

  return (
    <Pressable
      onPress={() => router.back()}
      style={{
        flex: 1,
        backgroundColor: "rgba(0,0,0,0.62)",
        justifyContent: "flex-end",
        paddingBottom: insets.bottom + 24,
        paddingHorizontal: 16,
      }}
    >
      <Pressable
        onPress={(e) => e.stopPropagation()}
        style={{
          backgroundColor: c.bgSurface,
          borderRadius: RADII.xl,
          borderWidth: 1,
          borderColor: c.borderStrong,
          padding: 16,
          gap: 10,
        }}
      >
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <Text style={{ fontSize: 15, fontWeight: "900", color: c.textPrimary }}>
            SwanGo Data & AI Command
          </Text>
          <Pressable onPress={() => router.back()} hitSlop={8}>
            <Ionicons name="close" size={20} color={c.textMuted} />
          </Pressable>
        </View>

        {actions.map((item) => (
          <Pressable
            key={item.route}
            onPress={() => {
              void Haptics.selectionAsync();
              router.replace(item.route);
            }}
            style={({ pressed }) => ({
              flexDirection: "row",
              alignItems: "center",
              gap: 12,
              backgroundColor: pressed ? c.bgElevated : c.bgCanvas,
              borderRadius: RADII.md,
              borderWidth: 1,
              borderColor: c.borderSubtle,
              padding: 12,
            })}
          >
            <View
              style={{
                width: 38,
                height: 38,
                borderRadius: 19,
                backgroundColor: c.bgElevated,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Ionicons name={item.icon} size={20} color={item.color} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 14, fontWeight: "800", color: c.textPrimary }}>{item.title}</Text>
              <Text style={{ fontSize: 11, color: c.textMuted }}>{item.sub}</Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={c.textMuted} />
          </Pressable>
        ))}
      </Pressable>
    </Pressable>
  );
}
