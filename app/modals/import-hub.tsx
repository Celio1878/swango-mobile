import { Ionicons } from "@expo/vector-icons";
import { Buffer } from "buffer";
import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system/legacy";
import { router } from "expo-router";
import React, { useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, Pressable, Text, TextInput, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  AppKeyboardToolbar,
  Button,
  Card,
  Chip,
} from "../../src/components/ui";
import { useVault } from "../../src/context/VaultContext";
import {
  parseSinacorPdfBuffer,
  parseXlsxFinancialBuffer,
} from "../../src/engines/binaryParsers";
import {
  parseB3CsvTrades,
  parseBankCsvOrOfx,
  parsePortfolioCsv,
  parseSinacorText,
  parseUsBrokerageCsv,
} from "../../src/engines/parsers";
import { useTheme } from "../../src/theme/ThemeContext";
import { RADII } from "../../src/theme/tokens";

type ImportSourceMode = "bank_ofx_csv" | "b3_csv" | "portfolio_csv" | "us_broker" | "sinacor";

export default function ImportHubModal() {
  const { i18n } = useTranslation();
  const { theme } = useTheme();
  const c = theme.colors;
  const insets = useSafeAreaInsets();
  const lang: "en" | "pt" = i18n.language?.startsWith("pt") ? "pt" : "en";

  const {
    macroBenchmarks,
    importCashflowEntries,
    importHoldings,
    importTrades,
    importSwanGoPackage,
  } = useVault();

  const [mode, setMode] = useState<ImportSourceMode>("bank_ofx_csv");
  const [pasteText, setPasteText] = useState("");
  const [importing, setImporting] = useState(false);

  const ingestRawText = (raw: string, label: string) => {
    const trimmed = raw.trim();
    if (!trimmed) return;

    if (trimmed.startsWith("{") && trimmed.includes("payload_sha256")) {
      try {
        const res = importSwanGoPackage(JSON.parse(trimmed));
        Alert.alert(res.ok ? "SwanGo" : "Error", res.message);
        if (res.ok) router.back();
        return;
      } catch {
        // fall through
      }
    }

    if (mode === "bank_ofx_csv") {
      const parsed = parseBankCsvOrOfx(trimmed);
      const added = importCashflowEntries(parsed);
      Alert.alert("SwanGo", `${label}: ${added} entries imported.`);
      if (added > 0) router.back();
    } else if (mode === "portfolio_csv") {
      const parsed = parsePortfolioCsv(trimmed);
      const added = importHoldings(parsed);
      Alert.alert("SwanGo", `${label}: ${added} holdings imported.`);
      if (added > 0) router.back();
    } else if (mode === "us_broker") {
      const parsed = parseUsBrokerageCsv(trimmed, macroBenchmarks.ptax_usd_brl || 5.5);
      const added = importTrades(parsed);
      Alert.alert("SwanGo", `${label}: ${added} US trades imported.`);
      if (added > 0) router.back();
    } else if (mode === "sinacor") {
      const parsed = parseSinacorText(trimmed);
      const added = importTrades(parsed);
      Alert.alert("SwanGo", `${label}: ${added} SINACOR trades imported.`);
      if (added > 0) router.back();
    } else {
      const parsed = parseB3CsvTrades(trimmed);
      const added = importTrades(parsed);
      Alert.alert("SwanGo", `${label}: ${added} B3 trades imported.`);
      if (added > 0) router.back();
    }
  };

  const handlePickDocument = async () => {
    const picked = await DocumentPicker.getDocumentAsync({
      type: ["*/*"],
      copyToCacheDirectory: true,
    });
    if (picked.canceled || !picked.assets?.[0]) return;
    const asset = picked.assets[0];
    const name = asset.name.toLowerCase();

    setImporting(true);
    try {
      if (name.endsWith(".xlsx") || name.endsWith(".pdf")) {
        const b64 = await FileSystem.readAsStringAsync(asset.uri, {
          encoding: FileSystem.EncodingType.Base64,
        });
        const bytes = new Uint8Array(Buffer.from(b64, "base64"));
        if (name.endsWith(".xlsx")) {
          const parsed = parseXlsxFinancialBuffer(
            bytes,
            mode === "bank_ofx_csv" ? "statement" : "b3"
          );
          let count = 0;
          if (parsed.entries.length) count += importCashflowEntries(parsed.entries);
          if (parsed.trades.length) count += importTrades(parsed.trades);
          Alert.alert(
            "SwanGo",
            count > 0
              ? `${asset.name}: ${count} ${lang === "pt" ? "registros importados localmente." : "records imported locally."}`
              : lang === "pt"
                ? "Nenhum lançamento ou operação identificado nesta planilha .xlsx."
                : "No entries or trades detected in this .xlsx spreadsheet."
          );
          if (count > 0) router.back();
          return;
        }

        const pdfRes = parseSinacorPdfBuffer(bytes);
        if (pdfRes.trades.length > 0) {
          const added = importTrades(pdfRes.trades);
          Alert.alert(
            "SwanGo",
            `${asset.name}: ${added} ${lang === "pt" ? "operações SINACOR importadas localmente." : "SINACOR trades imported locally."}`
          );
          router.back();
          return;
        }

        Alert.alert(
          "SwanGo Vision OCR",
          lang === "pt"
            ? "PDF sem texto digital (escaneado). Deseja abrir o Leitor Offline SmolVLM2 para extrair da imagem?"
            : "Scanned PDF with no digital text layer. Open offline SmolVLM2 Vision OCR scanner?",
          [
            { text: lang === "pt" ? "Cancelar" : "Cancel" },
            {
              text: "Vision OCR",
              onPress: () => router.replace("/modals/ai-receipt"),
            },
          ]
        );
        return;
      }

      const raw = await FileSystem.readAsStringAsync(asset.uri);
      ingestRawText(raw, asset.name);
    } catch (err: unknown) {
      Alert.alert("SwanGo", err instanceof Error ? err.message : "Import failed");
    } finally {
      setImporting(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.bgCanvas }}>
      <KeyboardAwareScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{
          paddingTop: insets.top + 12,
          paddingHorizontal: 16,
          paddingBottom: 60,
          gap: 12,
        }}
        bottomOffset={36}
      >
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <Text style={{ fontSize: 20, fontWeight: "800", color: c.textPrimary }}>
            {lang === "pt" ? "Central de Importação" : "Document & Statement Import"}
          </Text>
          <Pressable onPress={() => router.back()} hitSlop={10}>
            <Ionicons name="close" size={24} color={c.textSecondary} />
          </Pressable>
        </View>

        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
          {(
            [
              ["bank_ofx_csv", "OFX / Banco CSV"],
              ["b3_csv", "B3 Negociação"],
              ["portfolio_csv", "Carteira CSV"],
              ["us_broker", "US Broker CSV"],
              ["sinacor", "SINACOR Texto"],
            ] as const
          ).map(([k, label]) => (
            <Chip key={k} label={label} selected={mode === k} onPress={() => setMode(k)} />
          ))}
        </View>

        <Card style={{ gap: 10 }}>
          <Text style={{ fontSize: 13, color: c.textSecondary }}>
            {lang === "pt"
              ? "Selecione arquivos locais .ofx, .csv, .xlsx, .pdf (SINACOR) ou .swango.json."
              : "Pick local .ofx, .csv, .xlsx, .pdf (SINACOR) or .swango.json files."}
          </Text>
          <Button
            title={lang === "pt" ? "Escolher Arquivo do Aparelho" : "Pick File from Device"}
            loading={importing}
            onPress={handlePickDocument}
          />
        </Card>

        <Card style={{ gap: 10 }}>
          <Text style={{ fontSize: 13, fontWeight: "700", color: c.textPrimary }}>
            {lang === "pt" ? "Ou cole o conteúdo (OFX / CSV / SINACOR)" : "Or paste raw OFX / CSV / SINACOR text"}
          </Text>
          <TextInput
            multiline
            numberOfLines={6}
            value={pasteText}
            onChangeText={setPasteText}
            placeholder="Data;Descrição;Valor..."
            placeholderTextColor={c.textMuted}
            style={{
              minHeight: 130,
              borderRadius: RADII.md,
              borderWidth: 1,
              borderColor: c.borderStrong,
              backgroundColor: c.bgInput,
              color: c.textPrimary,
              padding: 12,
              fontSize: 13,
              textAlignVertical: "top",
            }}
          />
          <Button
            title={lang === "pt" ? "Processar Texto" : "Parse & Import"}
            variant="secondary"
            disabled={!pasteText.trim()}
            onPress={() => ingestRawText(pasteText, "Paste")}
          />
        </Card>
      </KeyboardAwareScrollView>
      <AppKeyboardToolbar />
    </View>
  );
}
