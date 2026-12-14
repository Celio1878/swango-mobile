import { Ionicons } from "@expo/vector-icons";
import * as Device from "expo-device";
import * as DocumentPicker from "expo-document-picker";
import { router } from "expo-router";
import React from "react";
import { useTranslation } from "react-i18next";
import { Alert, Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  formatBytesCompact,
  listPrimaryCatalogModels,
  recommendTierForMemory,
} from "../../src/ai/modelCatalog";
import { Badge, Button, Card, Chip } from "../../src/components/ui";
import { useAi } from "../../src/context/AiContext";
import type { AiBackendPreference } from "../../src/engines/types";
import { useTheme } from "../../src/theme/ThemeContext";
import { RADII } from "../../src/theme/tokens";

export default function AiModelsModal() {
  const { t, i18n } = useTranslation();
  const { theme } = useTheme();
  const c = theme.colors;
  const insets = useSafeAreaInsets();
  const lang: "en" | "pt" = i18n.language?.startsWith("pt") ? "pt" : "en";

  const {
    aiSettings,
    installedModels,
    downloadState,
    activeProviderLabel,
    downloadCatalogModel,
    importLocalModelFile,
    cancelDownload,
    deleteInstalledModel,
    updateAiSettings,
  } = useAi();

  const ramGb = Device.totalMemory ? (Device.totalMemory / 1024 ** 3).toFixed(1) : "—";
  const ramRec = recommendTierForMemory(Device.totalMemory);
  const catalogList = listPrimaryCatalogModels();

  const handleSideloadGguf = async () => {
    const picked = await DocumentPicker.getDocumentAsync({
      type: ["*/*"],
      copyToCacheDirectory: true,
    });
    if (picked.canceled || !picked.assets?.[0]) return;
    const asset = picked.assets[0];
    try {
      const rec = await importLocalModelFile(asset.uri, asset.name);
      if (rec) {
        Alert.alert(
          "SwanGo AI",
          lang === "pt"
            ? `Modelo local "${rec.filename}" verificado e ativado offline!`
            : `Local model "${rec.filename}" verified and activated offline!`
        );
      }
    } catch (err) {
      Alert.alert("SwanGo AI", err instanceof Error ? err.message : "Sideload failed");
    }
  };

  const handleDownload = async (modelId: string) => {
    try {
      await downloadCatalogModel(modelId);
      Alert.alert(
        "SwanGo AI",
        lang === "pt" ? "Modelo baixado e pronto para uso offline!" : "Model downloaded and ready offline!"
      );
    } catch (err) {
      Alert.alert("SwanGo AI", err instanceof Error ? err.message : "Download error");
    }
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.bgCanvas }}
      contentContainerStyle={{
        paddingTop: insets.top + 12,
        paddingHorizontal: 16,
        paddingBottom: insets.bottom + 40,
        gap: 14,
      }}
    >
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 19, fontWeight: "900", color: c.textPrimary }}>
            {t("ai.modelsTitle")}
          </Text>
          <Text style={{ fontSize: 11, color: c.textMuted }}>
            {t("ai.runtimeBadge")}: {activeProviderLabel}
          </Text>
        </View>
        <Pressable onPress={() => router.back()} hitSlop={10}>
          <Ionicons name="close" size={24} color={c.textSecondary} />
        </Pressable>
      </View>

      {/* Backend Preference Selector */}
      <Card style={{ gap: 8 }}>
        <Text style={{ fontSize: 13, fontWeight: "800", color: c.textPrimary }}>
          {lang === "pt" ? "Modo de Inteligência" : "AI Execution Mode"}
        </Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
          {(
            [
              ["auto", lang === "pt" ? "Automático" : "Auto"],
              ["on_device", lang === "pt" ? "Assistente no Aparelho" : "On-Device AI"],
              ["statistical", lang === "pt" ? "Análise Instantânea" : "Instant AI"],
            ] as Array<[AiBackendPreference, string]>
          ).map(([k, lbl]) => (
            <Chip
              key={k}
              label={lbl}
              selected={aiSettings.preferredBackend === k}
              onPress={() => updateAiSettings({ preferredBackend: k })}
            />
          ))}
        </View>
      </Card>

      {/* Download Progress */}
      {downloadState.phase !== "idle" && (
        <Card variant="accent" style={{ gap: 8 }}>
          <Text style={{ fontSize: 13, fontWeight: "800", color: c.textPrimary }}>
            {downloadState.phase === "verifying"
              ? lang === "pt"
                ? "Preparando modelo"
                : "Preparing model"
              : lang === "pt"
                ? "Baixando modelo"
                : "Downloading model"}{" "}
            · {downloadState.currentFilename}
          </Text>
          <Text style={{ fontSize: 11, color: c.textSecondary, fontVariant: ["tabular-nums"] }}>
            {formatBytesCompact(downloadState.bytesWritten)} / {formatBytesCompact(downloadState.bytesTotal)}
          </Text>
          <Button title={t("common.cancel")} variant="danger" compact onPress={() => void cancelDownload()} />
        </Card>
      )}

      {/* On-Device AI Models Catalog */}
      <Card style={{ gap: 10 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <Text style={{ fontSize: 14, fontWeight: "800", color: c.textPrimary, flex: 1 }}>
            {lang === "pt"
              ? "Modelos Apache-2.0 no Aparelho (100% Gratuitos)"
              : "Apache-2.0 On-Device Models (100% Free)"}
          </Text>
          <Badge label={`RAM ${ramGb} GB`} tone="cyan" />
        </View>
        {catalogList.map((spec) => {
          const installed = installedModels.find((m) => m.id === spec.id);
          const isActive =
            aiSettings.activeLlmId === spec.id || aiSettings.activeVisionId === spec.id;
          const isRecommended = ramRec.recommendedArtifactId === spec.id;

          return (
            <View
              key={spec.id}
              style={{
                backgroundColor: c.bgElevated,
                borderRadius: RADII.md,
                padding: 12,
                borderWidth: 1,
                borderColor: isActive ? c.accent : c.borderSubtle,
                gap: 6,
              }}
            >
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 6 }}>
                <Text style={{ fontSize: 13, fontWeight: "800", color: c.textPrimary, flex: 1 }}>
                  {spec.label}
                </Text>
                {isRecommended && <Badge label={lang === "pt" ? "Ideal" : "Best Fit"} tone="cyan" />}
                <Badge label={formatBytesCompact(spec.sizeBytes)} tone={installed ? "accent" : "neutral"} />
              </View>
              <Text style={{ fontSize: 11, color: c.textMuted }}>
                {lang === "pt" ? spec.descriptionPt : spec.descriptionEn}
              </Text>
              <View style={{ flexDirection: "row", gap: 8 }}>
                {!installed ? (
                  <Button
                    title={lang === "pt" ? "Baixar Modelo" : "Download Model"}
                    compact
                    disabled={downloadState.phase === "downloading" || downloadState.phase === "verifying"}
                    onPress={() => void handleDownload(spec.id)}
                    style={{ flex: 1 }}
                  />
                ) : (
                  <>
                    <Button
                      title={isActive ? (lang === "pt" ? "Ativo" : "Active") : (lang === "pt" ? "Ativar" : "Use")}
                      variant={isActive ? "primary" : "secondary"}
                      compact
                      style={{ flex: 1 }}
                      onPress={() =>
                        updateAiSettings(
                          spec.kind === "llm"
                            ? { activeLlmId: spec.id }
                            : { activeVisionId: spec.id, activeMmprojId: spec.pairedMmprojId ?? aiSettings.activeMmprojId }
                        )
                      }
                    />
                    <Button
                      title={t("common.delete")}
                      variant="danger"
                      compact
                      onPress={() => void deleteInstalledModel(spec.id)}
                    />
                  </>
                )}
              </View>
            </View>
          );
        })}
        <Button
          title={lang === "pt" ? "Importar .gguf Local (Air-Gapped)" : "Sideload Local .gguf (Air-Gapped)"}
          variant="outline"
          compact
          onPress={() => void handleSideloadGguf()}
        />
      </Card>
    </ScrollView>
  );
}
