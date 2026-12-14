import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import * as ImageManipulator from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import { router, useLocalSearchParams } from "expo-router";
import React, { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, Image, Pressable, Text, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  AppKeyboardToolbar,
  Badge,
  Button,
  Card,
  Chip,
  Input,
} from "../../src/components/ui";
import { useVault } from "../../src/context/VaultContext";
import { predictCategory } from "../../src/engines/autoCategorizer";
import { currentMonthKey } from "../../src/storage/localVault";
import { useTheme } from "../../src/theme/ThemeContext";
import { RADII } from "../../src/theme/tokens";

const KEYPAD = ["1", "2", "3", "4", "5", "6", "7", "8", "9", ",", "0", "⌫"];
const CATEGORIES = ["Alimentação", "Moradia", "Transporte", "Lazer", "Saúde", "Assinaturas", "Salário", "Outros"];

export default function QuickLogModal() {
  const { t, i18n } = useTranslation();
  const { theme } = useTheme();
  const c = theme.colors;
  const insets = useSafeAreaInsets();
  const lang: "en" | "pt" = i18n.language?.startsWith("pt") ? "pt" : "en";
  const params = useLocalSearchParams<{ amount?: string; description?: string; category?: string }>();

  const {
    accounts,
    canEditFinancials,
    merchantPriors,
    learnCategoryFeedback,
    addCashflowEntry,
    addInstallmentCashflowEntries,
  } = useVault();

  const [entryType, setEntryType] = useState<"expense" | "income">("expense");
  const [amountStr, setAmountStr] = useState(params.amount ? String(params.amount).replace(".", ",") : "0");
  const [description, setDescription] = useState(params.description || "");
  const [category, setCategory] = useState(params.category || "Alimentação");
  const [selectedAccountId, setSelectedAccountId] = useState<string | null>(accounts[0]?.id ?? null);
  const [isEssential, setIsEssential] = useState(true);
  const [installments, setInstallments] = useState(1);
  const [receiptUri, setReceiptUri] = useState<string | null>(null);

  const numericAmount = Number.parseFloat(amountStr.replace(/\./g, "").replace(",", ".")) || 0;

  const autoSuggestion = useMemo(() => {
    if (!description.trim()) return null;
    const pred = predictCategory(description, numericAmount, merchantPriors, entryType);
    if (pred.confidence < 0.48 || pred.category === category) return null;
    return pred;
  }, [description, numericAmount, merchantPriors, entryType, category]);

  const handleKeyPress = (key: string) => {
    void Haptics.selectionAsync();
    if (key === "⌫") {
      setAmountStr((prev) => (prev.length <= 1 ? "0" : prev.slice(0, -1)));
      return;
    }
    if (key === ",") {
      if (!amountStr.includes(",")) setAmountStr((prev) => `${prev},`);
      return;
    }
    setAmountStr((prev) => {
      if (prev === "0") return key;
      const [, dec] = prev.split(",");
      if (dec !== undefined && dec.length >= 2) return prev;
      return `${prev}${key}`;
    });
  };

  const handlePickReceipt = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      quality: 0.7,
    });
    if (res.canceled || !res.assets?.[0]) return;
    const manip = await ImageManipulator.manipulateAsync(
      res.assets[0].uri,
      [{ resize: { width: 800 } }],
      { compress: 0.65, format: ImageManipulator.SaveFormat.JPEG, base64: true }
    );
    if (manip.base64) {
      setReceiptUri(`data:image/jpeg;base64,${manip.base64}`);
    } else {
      setReceiptUri(manip.uri);
    }
  };

  const handleSave = () => {
    if (!canEditFinancials) {
      Alert.alert("SwanGo", lang === "pt" ? "Modo somente leitura neste workspace." : "Read-only workspace role.");
      return;
    }
    if (numericAmount <= 0) {
      Alert.alert("SwanGo", lang === "pt" ? "Informe um valor maior que R$ 0,00." : "Enter an amount > R$ 0.00.");
      return;
    }

    const today = new Date().toISOString().slice(0, 10);
    const cleanDesc = description.trim() || category;

    if (entryType === "expense" && installments > 1) {
      addInstallmentCashflowEntries({
        account_id: selectedAccountId,
        category,
        description: cleanDesc,
        totalAmountBrl: numericAmount,
        installmentsCount: installments,
        is_essential: isEssential,
        startDateIso: today,
        receipt_thumbnail_uri: receiptUri,
      });
    } else {
      addCashflowEntry({
        account_id: selectedAccountId,
        entry_type: entryType,
        category,
        description: cleanDesc,
        amount_brl: numericAmount,
        is_essential: entryType === "income" ? false : isEssential,
        competence_month: currentMonthKey(),
        occurred_on: today,
        source_type: "manual",
        verification_status: "verified",
        receipt_thumbnail_uri: receiptUri,
      });
    }
    if (description.trim()) {
      learnCategoryFeedback(cleanDesc, category, entryType === "income" ? false : isEssential);
    }
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    router.back();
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
        {/* Header */}
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <Text style={{ fontSize: 20, fontWeight: "800", color: c.textPrimary }}>
            {t("modals.quickLogTitle")}
          </Text>
          <Pressable onPress={() => router.back()} hitSlop={10}>
            <Ionicons name="close" size={24} color={c.textSecondary} />
          </Pressable>
        </View>

        {/* Expense / Income Toggle */}
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Button
            title={t("modals.expense")}
            variant={entryType === "expense" ? "danger" : "outline"}
            onPress={() => setEntryType("expense")}
            style={{ flex: 1 }}
            compact
          />
          <Button
            title={t("modals.income")}
            variant={entryType === "income" ? "primary" : "outline"}
            onPress={() => setEntryType("income")}
            style={{ flex: 1 }}
            compact
          />
        </View>

        {/* Digital Amount Display */}
        <Card style={{ alignItems: "center", paddingVertical: 14 }}>
          <Text
            style={{
              fontSize: 34,
              fontWeight: "900",
              color: entryType === "expense" ? c.rose : c.accent,
              fontVariant: ["tabular-nums"],
            }}
          >
            R$ {amountStr}
          </Text>
          {entryType === "expense" && installments > 1 && (
            <Text style={{ fontSize: 12, color: c.textMuted, marginTop: 4 }}>
              {installments}x R$ {(numericAmount / installments).toFixed(2)}
            </Text>
          )}
        </Card>

        {/* Tactile Haptic Keypad */}
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {KEYPAD.map((k) => (
            <Pressable
              key={k}
              onPress={() => handleKeyPress(k)}
              style={({ pressed }) => ({
                width: "31.5%",
                height: 48,
                borderRadius: RADII.md,
                backgroundColor: pressed ? c.accentSoft : c.bgSurface,
                borderWidth: 1,
                borderColor: c.borderSubtle,
                alignItems: "center",
                justifyContent: "center",
              })}
            >
              <Text style={{ fontSize: 20, fontWeight: "800", color: c.textPrimary }}>{k}</Text>
            </Pressable>
          ))}
        </View>

        <Input
          label={lang === "pt" ? "Descrição" : "Description"}
          value={description}
          onChangeText={setDescription}
          placeholder="Ex: Supermercado, Uber, Salário"
        />

        {autoSuggestion && (
          <Pressable
            onPress={() => {
              void Haptics.selectionAsync();
              setCategory(autoSuggestion.category);
              setIsEssential(autoSuggestion.isEssential);
            }}
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              backgroundColor: c.cyanSoft,
              borderColor: c.cyan,
              borderWidth: 1,
              borderRadius: RADII.md,
              paddingHorizontal: 12,
              paddingVertical: 8,
            }}
          >
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <Badge label={t("ai.suggestedCategory")} tone="cyan" />
              <Text style={{ fontSize: 12, fontWeight: "700", color: c.textPrimary }}>
                {autoSuggestion.category} ({Math.round(autoSuggestion.confidence * 100)}%)
              </Text>
            </View>
            <Text style={{ fontSize: 11, fontWeight: "700", color: c.cyan }}>{t("ai.tapToApply")}</Text>
          </Pressable>
        )}

        {accounts.length > 0 && (
          <View style={{ gap: 6 }}>
            <Text style={{ fontSize: 12, fontWeight: "700", color: c.textSecondary }}>
              {lang === "pt" ? "Conta / Cartão" : "Account / Card"}
            </Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
              {accounts.map((acc) => (
                <Chip
                  key={acc.id}
                  label={acc.name}
                  selected={selectedAccountId === acc.id}
                  onPress={() => setSelectedAccountId(acc.id)}
                />
              ))}
            </View>
          </View>
        )}

        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
          {CATEGORIES.map((cat) => (
            <Chip key={cat} label={cat} selected={category === cat} onPress={() => setCategory(cat)} />
          ))}
        </View>

        {entryType === "expense" && (
          <View style={{ gap: 8 }}>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
              <Chip
                label={t("modals.essential")}
                selected={isEssential}
                onPress={() => setIsEssential((v) => !v)}
              />
              {[1, 2, 3, 6, 10, 12].map((n) => (
                <Chip
                  key={n}
                  label={`${n}x`}
                  selected={installments === n}
                  onPress={() => setInstallments(n)}
                />
              ))}
            </View>
          </View>
        )}

        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <Button
            title={t("modals.attachReceipt")}
            variant="outline"
            compact
            onPress={handlePickReceipt}
          />
          <Button
            title={t("ai.scanReceipt")}
            variant="secondary"
            compact
            onPress={() => router.replace("/modals/ai-receipt")}
          />
          {receiptUri ? (
            <Image
              source={{ uri: receiptUri }}
              style={{ width: 38, height: 38, borderRadius: 8, borderWidth: 1, borderColor: c.accent }}
            />
          ) : null}
        </View>

        <Button
          title={t("common.save")}
          onPress={handleSave}
          disabled={!canEditFinancials || numericAmount <= 0}
        />
      </KeyboardAwareScrollView>
      <AppKeyboardToolbar />
    </View>
  );
}
