import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import React, { useState } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, View } from "react-native";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Badge, Button, Card, Chip, Input } from "../../src/components/ui";
import { useAi } from "../../src/context/AiContext";
import { useTheme } from "../../src/theme/ThemeContext";
import { RADII } from "../../src/theme/tokens";

export default function AiCopilotModal() {
  const { t, i18n } = useTranslation();
  const { theme } = useTheme();
  const c = theme.colors;
  const insets = useSafeAreaInsets();
  const lang: "en" | "pt" = i18n.language?.startsWith("pt") ? "pt" : "en";
  const params = useLocalSearchParams<{ seedPrompt?: string }>();

  const {
    chatMessages,
    isGenerating,
    activeProviderLabel,
    lastCriticReport,
    askCopilot,
    runNlWhatIf,
    clearChat,
  } = useAi();

  const [input, setInput] = useState(params.seedPrompt || "");
  const [streamingDraft, setStreamingDraft] = useState("");
  const [whatIfSummary, setWhatIfSummary] = useState<string | null>(null);

  const quickChips =
    lang === "pt"
      ? [
          "Onde estou vazando dinheiro?",
          "Como está minha fatura e melhor dia?",
          "Posso bater minha meta mais rápido no CDI?",
          "Resumo da minha saúde financeira",
        ]
      : [
          "Where am I leaking money?",
          "Check my card cycles & best buy day",
          "Can I reach my goal faster at CDI?",
          "Summarize my financial health",
        ];

  const handleSend = async (textOverride?: string) => {
    const prompt = (textOverride ?? input).trim();
    if (!prompt || isGenerating) return;
    if (!textOverride) setInput("");
    setStreamingDraft("");
    const res = await askCopilot(prompt, (partial) => setStreamingDraft(partial));
    setStreamingDraft("");
    if (!res.ok) {
      Alert.alert("SwanGo AI", res.error || "Unable to complete local inference");
    }
  };

  const handleRunWhatIf = async () => {
    const prompt = input.trim() || (lang === "pt" ? "Posso parcelar R$ 4.000 em 10x se a SELIC subir 1%?" : "Can I finance R$ 4,000 in 10x if SELIC rises 1%?");
    const res = await runNlWhatIf(prompt);
    setWhatIfSummary(`${res.headline}\n${res.explanation} (Critic ${res.critic.score}/100)`);
  };

  return (
    <KeyboardAvoidingView
      behavior="padding"
      style={{ flex: 1, backgroundColor: c.bgCanvas, paddingTop: insets.top + 12 }}
    >
      {/* Header */}
      <View
        style={{
          flexDirection: "row",
          justifyContent: "space-between",
          alignItems: "center",
          paddingHorizontal: 16,
          paddingBottom: 10,
        }}
      >
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 18, fontWeight: "900", color: c.textPrimary }}>
            {t("ai.askCopilot")}
          </Text>
          <View style={{ flexDirection: "row", gap: 6, marginTop: 4, flexWrap: "wrap" }}>
            <Badge label={activeProviderLabel} tone="cyan" />
            <Badge
              label={
                lastCriticReport
                  ? `Critic ${lastCriticReport.score}/100`
                  : t("ai.unlimited")
              }
              tone="accent"
            />
          </View>
        </View>
        <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
          <Pressable onPress={() => router.push("/modals/ai-models")} hitSlop={8}>
            <Ionicons name="hardware-chip-outline" size={20} color={c.accent} />
          </Pressable>
          <Pressable onPress={clearChat} hitSlop={8}>
            <Ionicons name="trash-outline" size={19} color={c.textMuted} />
          </Pressable>
          <Pressable onPress={() => router.back()} hitSlop={8}>
            <Ionicons name="close" size={24} color={c.textSecondary} />
          </Pressable>
        </View>
      </View>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 16, gap: 10 }}
      >
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
          <Chip
            label={lang === "pt" ? "Simular What-If" : "Run What-If Graph"}
            selected={Boolean(whatIfSummary)}
            onPress={() => void handleRunWhatIf()}
          />
          {quickChips.map((chip) => (
            <Chip key={chip} label={chip} onPress={() => void handleSend(chip)} />
          ))}
        </ScrollView>

        {whatIfSummary && (
          <Card variant="accent" style={{ gap: 4 }}>
            <Text style={{ fontSize: 12, color: c.textPrimary, lineHeight: 18 }}>
              {whatIfSummary}
            </Text>
          </Card>
        )}

        {chatMessages.length === 0 && !streamingDraft && (
          <Card variant="accent" style={{ gap: 6 }}>
            <Text style={{ fontSize: 13, fontWeight: "700", color: c.textPrimary }}>
              {t("ai.copilotSubtitle")}
            </Text>
            <Text style={{ fontSize: 12, color: c.textSecondary }}>
              {lang === "pt"
                ? "Funciona instantaneamente offline com suas finanças reais, ou com assistentes avançados baixados no aparelho."
                : "Runs immediately offline with your real finances, or upgrades with downloaded on-device AI assistants."}
            </Text>
          </Card>
        )}

        {chatMessages.map((msg) => {
          const isUser = msg.role === "user";
          return (
            <View
              key={msg.id}
              style={{
                alignSelf: isUser ? "flex-end" : "flex-start",
                maxWidth: "90%",
                backgroundColor: isUser ? c.accentSoft : c.bgSurface,
                borderColor: isUser ? c.accent : c.borderSubtle,
                borderWidth: 1,
                borderRadius: RADII.lg,
                padding: 12,
                gap: 6,
              }}
            >
              <Text style={{ fontSize: 13, color: c.textPrimary, lineHeight: 19 }}>
                {msg.content}
              </Text>
              {!isUser && (
                <Text style={{ fontSize: 10, color: c.textMuted }}>{msg.provider}</Text>
              )}
            </View>
          );
        })}

        {isGenerating && (
          <View
            style={{
              alignSelf: "flex-start",
              maxWidth: "90%",
              backgroundColor: c.bgSurface,
              borderColor: c.cyan,
              borderWidth: 1,
              borderRadius: RADII.lg,
              padding: 12,
              gap: 6,
            }}
          >
            <ActivityIndicator size="small" color={c.cyan} />
            {streamingDraft ? (
              <Text style={{ fontSize: 13, color: c.textPrimary, lineHeight: 19 }}>
                {streamingDraft}
              </Text>
            ) : null}
          </View>
        )}
      </ScrollView>

      <View
        style={{
          paddingHorizontal: 16,
          paddingTop: 8,
          paddingBottom: Math.max(12, insets.bottom + 8),
          borderTopWidth: 1,
          borderTopColor: c.borderSubtle,
          backgroundColor: c.bgSurface,
          flexDirection: "row",
          gap: 8,
          alignItems: "center",
        }}
      >
        <View style={{ flex: 1 }}>
          <Input
            placeholder={t("ai.promptPlaceholder")}
            value={input}
            onChangeText={setInput}
          />
        </View>
        <Button
          title={lang === "pt" ? "Enviar" : "Ask"}
          compact
          loading={isGenerating}
          disabled={!input.trim()}
          onPress={() => void handleSend()}
        />
      </View>
    </KeyboardAvoidingView>
  );
}
