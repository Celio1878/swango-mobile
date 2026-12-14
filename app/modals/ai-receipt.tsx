import { Ionicons } from "@expo/vector-icons";
import * as ImageManipulator from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import { router } from "expo-router";
import React, { useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, Image, Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Badge, Button, Card } from "../../src/components/ui";
import { useAi } from "../../src/context/AiContext";
import type { ReceiptExtractionResult } from "../../src/engines/types";
import { useTheme } from "../../src/theme/ThemeContext";
import { RADII } from "../../src/theme/tokens";

export default function AiReceiptModal() {
  const { t, i18n } = useTranslation();
  const { theme } = useTheme();
  const c = theme.colors;
  const insets = useSafeAreaInsets();
  const lang: "en" | "pt" = i18n.language?.startsWith("pt") ? "pt" : "en";

  const { scanReceiptImage, isGenerating } = useAi();

  const [previewUri, setPreviewUri] = useState<string | null>(null);
  const [extraction, setExtraction] = useState<ReceiptExtractionResult | null>(null);

  const processPickedAsset = async (uri: string) => {
    const manip = await ImageManipulator.manipulateAsync(
      uri,
      [{ resize: { width: 900 } }],
      { compress: 0.72, format: ImageManipulator.SaveFormat.JPEG, base64: true }
    );
    const dataUri = manip.base64 ? `data:image/jpeg;base64,${manip.base64}` : manip.uri;
    setPreviewUri(dataUri);
    setExtraction(null);

    const res = await scanReceiptImage(dataUri);
    if (res.ok && res.extraction) {
      setExtraction(res.extraction);
    } else {
      Alert.alert("SwanGo Vision", res.error || "Unable to extract receipt", [
        { text: t("ai.modelsTitle"), onPress: () => router.push("/modals/ai-models") },
        { text: "OK" },
      ]);
    }
  };

  const pickFromGallery = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.8 });
    if (!res.canceled && res.assets?.[0]) {
      await processPickedAsset(res.assets[0].uri);
    }
  };

  const captureCamera = async () => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      Alert.alert("SwanGo", lang === "pt" ? "Permita acesso à câmera para fotografar o cupom." : "Allow camera permission to capture receipt.");
      return;
    }
    const res = await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], quality: 0.8 });
    if (!res.canceled && res.assets?.[0]) {
      await processPickedAsset(res.assets[0].uri);
    }
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.bgCanvas }}
      contentContainerStyle={{
        paddingTop: insets.top + 12,
        paddingHorizontal: 16,
        paddingBottom: insets.bottom + 36,
        gap: 14,
      }}
    >
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
        <View>
          <Text style={{ fontSize: 19, fontWeight: "900", color: c.textPrimary }}>
            {t("ai.scanReceipt")}
          </Text>
          <Text style={{ fontSize: 11, color: c.textMuted }}>
            {lang === "pt" ? "Leitor Offline de Cupons no Aparelho" : "100% Offline On-Device Receipt Scanner"}
          </Text>
        </View>
        <Pressable onPress={() => router.back()} hitSlop={10}>
          <Ionicons name="close" size={24} color={c.textSecondary} />
        </Pressable>
      </View>

      <Card style={{ gap: 10 }}>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Button title={lang === "pt" ? "Fotografar Cupom" : "Take Photo"} loading={isGenerating} onPress={() => void captureCamera()} style={{ flex: 1 }} />
          <Button title={lang === "pt" ? "Galeria" : "Gallery"} variant="secondary" loading={isGenerating} onPress={() => void pickFromGallery()} style={{ flex: 1 }} />
        </View>
        <Button title={t("ai.modelsTitle")} variant="outline" compact onPress={() => router.push("/modals/ai-models")} />
      </Card>

      {previewUri && (
        <Image
          source={{ uri: previewUri }}
          style={{ width: "100%", height: 210, borderRadius: RADII.lg, backgroundColor: c.bgElevated }}
          resizeMode="contain"
        />
      )}

      {extraction && (
        <Card variant="accent" style={{ gap: 8 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <Badge label={extraction.provider} tone="cyan" />
            <Badge label={`${Math.round(extraction.confidence * 100)}% conf`} tone="accent" />
          </View>
          <Text style={{ fontSize: 15, fontWeight: "800", color: c.textPrimary }}>
            {extraction.merchant} · R$ {extraction.amount_brl.toFixed(2)}
          </Text>
          <Text style={{ fontSize: 12, color: c.textSecondary }}>
            {extraction.category} · {extraction.date_iso} · {extraction.installments}x
          </Text>
          <Button
            title={lang === "pt" ? "Confirmar no Lançamento Rápido" : "Prefill Quick-Log"}
            onPress={() =>
              router.replace({
                pathname: "/modals/quick-log",
                params: {
                  amount: extraction.amount_brl > 0 ? String(extraction.amount_brl) : "",
                  description: extraction.merchant,
                  category: extraction.category,
                },
              })
            }
          />
        </Card>
      )}
    </ScrollView>
  );
}
