import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { router, useLocalSearchParams } from "expo-router";
import React, { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, Pressable, Text, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  AppKeyboardToolbar,
  Badge,
  Button,
  Card,
  Chip,
  Input,
  MoneyText,
  TrafficLightPill,
} from "../../src/components/ui";
import { useVault } from "../../src/context/VaultContext";
import { evaluateCanIBuy } from "../../src/engines/canIBuy";
import type { PaymentMethodType, PurchaseType } from "../../src/engines/types";
import { useTheme } from "../../src/theme/ThemeContext";
import { RADII } from "../../src/theme/tokens";

const PURCHASE_TYPES: Array<{ key: PurchaseType; pt: string; en: string }> = [
  { key: "consumer_good", pt: "Produto / Item", en: "Consumer Good" },
  { key: "service_contract", pt: "Serviço / Viagem", en: "Service" },
  { key: "vehicle_property", pt: "Veículo / Imóvel", en: "Vehicle / Property" },
  { key: "b3_asset", pt: "Ação / FII / ETF B3", en: "B3 Asset" },
  { key: "crypto", pt: "Criptoativo", en: "Crypto" },
  { key: "us_stock", pt: "Ação EUA / BDR", en: "US Stock / BDR" },
];

export default function CanIBuyModal() {
  const { t, i18n } = useTranslation();
  const { theme } = useTheme();
  const c = theme.colors;
  const insets = useSafeAreaInsets();
  const lang: "en" | "pt" = i18n.language?.startsWith("pt") ? "pt" : "en";
  const params = useLocalSearchParams<{ ticker?: string; amount?: string; itemName?: string }>();

  const {
    cashflowSummary,
    holdings,
    marketCatalog,
    macroBenchmarks,
    meta,
    recordDecision,
    createTradeProposal,
  } = useVault();

  const [purchaseType, setPurchaseType] = useState<PurchaseType>(
    params.ticker ? "b3_asset" : "consumer_good"
  );
  const [itemName, setItemName] = useState(params.itemName || params.ticker || "");
  const [amountStr, setAmountStr] = useState(params.amount || "1500");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodType>("cash_pix");
  const [installmentsStr, setInstallmentsStr] = useState("6");
  const [cashDiscountStr, setCashDiscountStr] = useState("5");
  const [creditRateStr, setCreditRateStr] = useState("0");

  const matchedAsset = useMemo(() => {
    const tk = itemName.trim().toUpperCase();
    return marketCatalog.find((a) => a.ticker === tk);
  }, [itemName, marketCatalog]);

  const proposedAmount = Math.max(0, Number.parseFloat(amountStr.replace(",", ".")) || 0);

  const result = useMemo(
    () =>
      evaluateCanIBuy({
        asset: matchedAsset,
        purchaseType,
        itemName: itemName.trim() || matchedAsset?.ticker || "Item",
        paymentMethod,
        installmentsCount: Math.max(1, Number.parseInt(installmentsStr, 10) || 1),
        cashDiscountPct: Number.parseFloat(cashDiscountStr.replace(",", ".")) || 0,
        creditInterestMonthlyPct: Number.parseFloat(creditRateStr.replace(",", ".")) || 0,
        proposedAmountBrl: proposedAmount,
        cashflow: cashflowSummary,
        holdings,
        targetAllocationPct: meta.targetAllocationPct,
        riskProfile: meta.riskProfile,
        cdiAnnualPct: macroBenchmarks.cdi_annual_pct,
        lang,
      }),
    [
      matchedAsset,
      purchaseType,
      itemName,
      paymentMethod,
      installmentsStr,
      cashDiscountStr,
      creditRateStr,
      proposedAmount,
      cashflowSummary,
      holdings,
      meta.targetAllocationPct,
      meta.riskProfile,
      macroBenchmarks.cdi_annual_pct,
      lang,
    ]
  );

  const handleSaveDecision = () => {
    const verdict =
      result.finance_traffic_light === "GREEN"
        ? "FAVORABLE"
        : result.finance_traffic_light === "YELLOW"
          ? "CAUTION"
          : "HOLD";
    recordDecision({
      title: result.item_name || result.ticker,
      category:
        purchaseType === "b3_asset" || purchaseType === "crypto" || purchaseType === "us_stock"
          ? "trade_possibility"
          : "purchase_budget",
      ticker: matchedAsset?.ticker || (purchaseType !== "consumer_good" ? itemName.trim().toUpperCase() : undefined),
      amount_brl: result.proposed_amount_brl,
      reference_price_brl: matchedAsset?.close_price_brl,
      finance_traffic_light: result.finance_traffic_light,
      review_verdict: verdict,
      review_score: result.total_buy_score,
      review_rationale: result.verdict_headline,
      personal_decision:
        result.finance_traffic_light === "RED"
          ? "WAIT_SURPLUS"
          : purchaseType === "consumer_good"
            ? "APPROVE_BUY"
            : "FOLLOW_TRADE",
      personal_notes: result.payment_math.explanation,
    });
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    Alert.alert("SwanGo", lang === "pt" ? "Decisão gravada no histórico!" : "Decision saved to log!");
  };

  const handleCreateProposal = async () => {
    const res = await createTradeProposal({
      title: result.item_name,
      proposal_type:
        purchaseType === "crypto"
          ? "crypto"
          : purchaseType === "us_stock"
            ? "us_stock"
            : purchaseType === "b3_asset"
              ? "b3_asset"
              : "consumer_purchase",
      ticker: matchedAsset?.ticker,
      side: "BUY",
      proposed_amount_brl: result.proposed_amount_brl,
      entry_price_brl: matchedAsset?.close_price_brl,
      thesis_notes: result.verdict_headline,
    });
    Alert.alert(res.ok ? "SwanGo" : "Notice", res.ok ? "Proposal created in Hub!" : res.error || "Saved locally");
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
            {t("modals.canIBuyTitle")}
          </Text>
          <Pressable onPress={() => router.back()} hitSlop={10}>
            <Ionicons name="close" size={24} color={c.textSecondary} />
          </Pressable>
        </View>

        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
          {PURCHASE_TYPES.map((pt) => (
            <Chip
              key={pt.key}
              label={lang === "pt" ? pt.pt : pt.en}
              selected={purchaseType === pt.key}
              onPress={() => setPurchaseType(pt.key)}
            />
          ))}
        </View>

        <Card style={{ gap: 10 }}>
          <Input
            label={lang === "pt" ? "Item ou Ticker" : "Item or Ticker"}
            value={itemName}
            onChangeText={setItemName}
            placeholder="Ex: Notebook, WEGE3, BTC"
          />
          <Input
            label={lang === "pt" ? "Valor total (R$)" : "Proposed Amount (R$)"}
            value={amountStr}
            onChangeText={setAmountStr}
            keyboardType="decimal-pad"
          />
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Button
              title={t("modals.cashPix")}
              variant={paymentMethod === "cash_pix" ? "primary" : "outline"}
              onPress={() => setPaymentMethod("cash_pix")}
              style={{ flex: 1 }}
              compact
            />
            <Button
              title={t("modals.creditCard")}
              variant={paymentMethod === "credit_installments" ? "primary" : "outline"}
              onPress={() => setPaymentMethod("credit_installments")}
              style={{ flex: 1 }}
              compact
            />
          </View>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <View style={{ flex: 1 }}>
              <Input label={lang === "pt" ? "Desconto PIX %" : "PIX Discount %"} value={cashDiscountStr} onChangeText={setCashDiscountStr} keyboardType="decimal-pad" />
            </View>
            <View style={{ flex: 1 }}>
              <Input label={lang === "pt" ? "Parcelas" : "Months"} value={installmentsStr} onChangeText={setInstallmentsStr} keyboardType="number-pad" />
            </View>
            <View style={{ flex: 1 }}>
              <Input label={lang === "pt" ? "Juros %/m" : "Rate %/mo"} value={creditRateStr} onChangeText={setCreditRateStr} keyboardType="decimal-pad" />
            </View>
          </View>
        </Card>

        {/* Verdict & Payment Math */}
        <Card style={{ gap: 10 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <TrafficLightPill light={result.finance_traffic_light} label={`${result.verdict} (${result.total_buy_score}/100)`} />
            <Badge label={result.payment_math.recommended_payment} tone="cyan" />
          </View>
          <Text style={{ fontSize: 13, fontWeight: "700", color: c.textPrimary }}>
            {result.verdict_headline}
          </Text>
          <Text style={{ fontSize: 12, color: c.textSecondary }}>
            {result.payment_math.explanation}
          </Text>
          <View style={{ flexDirection: "row", justifyContent: "space-between", backgroundColor: c.bgElevated, padding: 10, borderRadius: RADII.md }}>
            <View>
              <Text style={{ fontSize: 10, color: c.textMuted }}>{lang === "pt" ? "Caixa após compra" : "Cash After"}</Text>
              <MoneyText value={result.available_cash_after_brl} style={{ fontSize: 13, fontWeight: "800" }} />
            </View>
            <View>
              <Text style={{ fontSize: 10, color: c.textMuted }}>{lang === "pt" ? "NPV Parcelado CDI" : "CDI NPV"}</Text>
              <MoneyText value={result.payment_math.installments_npv_cdi_brl} style={{ fontSize: 13, fontWeight: "800" }} />
            </View>
          </View>
          {result.checklist.map((item) => (
            <View key={item.key} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <Ionicons
                name={item.passed ? "checkmark-circle" : "alert-circle"}
                size={15}
                color={item.passed ? c.accent : c.amber}
              />
              <Text style={{ fontSize: 11, color: c.textSecondary, flex: 1 }}>
                {item.label}: {item.detail}
              </Text>
            </View>
          ))}
        </Card>

        <View style={{ flexDirection: "row", gap: 8 }}>
          <Button title={t("modals.saveDecisionBtn")} onPress={handleSaveDecision} style={{ flex: 1 }} />
          <Button title={lang === "pt" ? "Propor no Hub" : "Create Proposal"} variant="secondary" onPress={handleCreateProposal} style={{ flex: 1 }} />
        </View>
      </KeyboardAwareScrollView>
      <AppKeyboardToolbar />
    </View>
  );
}
