import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React, { useState } from "react";
import { useTranslation } from "react-i18next";
import { ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { EnvelopeBurnRings } from "../../src/components/skia/EnvelopeBurnRings";
import { FinancialPulseOrb } from "../../src/components/skia/FinancialPulseOrb";
import { RunwayScrubberChart } from "../../src/components/skia/RunwayScrubberChart";
import {
  Badge,
  Button,
  Card,
  MoneyText,
  ScreenHeader,
  TrafficLightPill,
} from "../../src/components/ui";
import { useAi } from "../../src/context/AiContext";
import { useVault } from "../../src/context/VaultContext";
import { useTheme } from "../../src/theme/ThemeContext";

export default function PulseScreen() {
  const { t, i18n } = useTranslation();
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const {
    hasUserData,
    meta,
    cashflowSummary,
    pipelineReport,
    macroBenchmarks,
    runway12m,
    upcomingBills,
    cardCycles,
    envelopeEvals,
    holdings,
    decisions,
    moneyLeaks,
    markBillPaid,
  } = useVault();
  const { activeProviderLabel, generateWeeklyBriefing } = useAi();

  const [isScrubbing, setIsScrubbing] = useState(false);
  const c = theme.colors;
  const lang: "en" | "pt" = i18n.language?.startsWith("pt") ? "pt" : "en";
  const light = pipelineReport.gold.finance_traffic_light;
  const lightLabel = !hasUserData
    ? t("common.awaitingData")
    : light === "GREEN"
      ? t("common.healthy")
      : light === "YELLOW"
        ? t("common.caution")
        : t("common.overLimit");

  const essentialMonthly = cashflowSummary.monthly_essential_expenses_brl;
  const reserveMonths =
    essentialMonthly > 0 ? cashflowSummary.liquid_emergency_reserve_brl / essentialMonthly : 0;
  const totalPortfolioBrl = holdings.reduce(
    (sum, h) => sum + h.quantity * h.current_price_brl,
    0
  );
  const creditAvail = Math.max(
    0,
    (cashflowSummary.credit_card_limit_brl ?? 0) - (cashflowSummary.credit_card_used_brl ?? 0)
  );

  return (
    <ScrollView
      scrollEnabled={!isScrubbing}
      style={{ flex: 1, backgroundColor: c.bgCanvas }}
      contentContainerStyle={{
        paddingTop: insets.top + 12,
        paddingHorizontal: 16,
        paddingBottom: 110,
        gap: 14,
      }}
    >
      <ScreenHeader
        title={t("pulse.title")}
        subtitle={`${meta.name} • ${t("pulse.subtitle")}`}
        rightSlot={
          <View style={{ flexDirection: "row", gap: 6, alignItems: "center" }}>
            <TrafficLightPill light={hasUserData ? light : "YELLOW"} label={lightLabel} />
            <Badge label={lang === "pt" ? "100% Local" : "Local-First"} tone="accent" />
          </View>
        }
      />

      {/* Live Macro Strip */}
      <Card padding={12}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
          <Text style={{ fontSize: 11, fontWeight: "700", color: c.textSecondary, fontVariant: ["tabular-nums"] }}>
            SELIC: {macroBenchmarks.selic_annual_pct > 0 ? `${macroBenchmarks.selic_annual_pct}%` : "—"}
          </Text>
          <Text style={{ fontSize: 11, fontWeight: "700", color: c.textSecondary, fontVariant: ["tabular-nums"] }}>
            CDI: {macroBenchmarks.cdi_annual_pct > 0 ? `${macroBenchmarks.cdi_annual_pct}%` : "—"}
          </Text>
          <Text style={{ fontSize: 11, fontWeight: "700", color: c.amber, fontVariant: ["tabular-nums"] }}>
            IPCA: {macroBenchmarks.ipca_12m_pct > 0 ? `${macroBenchmarks.ipca_12m_pct}%` : "—"}
          </Text>
          <Text style={{ fontSize: 11, fontWeight: "700", color: c.cyan, fontVariant: ["tabular-nums"] }}>
            USD/BRL: {macroBenchmarks.ptax_usd_brl > 0 ? `R$ ${macroBenchmarks.ptax_usd_brl.toFixed(2)}` : "—"}
          </Text>
        </View>
      </Card>

      {/* AI Weekly CFO Briefing & Money Leak Radar */}
      <Card variant="accent" style={{ gap: 8 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Ionicons name="sparkles" size={16} color={c.cyan} />
            <Text style={{ fontSize: 14, fontWeight: "800", color: c.textPrimary }}>
              {t("ai.weeklyBriefingTitle")}
            </Text>
          </View>
          <Badge label={activeProviderLabel} tone="cyan" />
        </View>
        <Text style={{ fontSize: 12, color: c.textSecondary, lineHeight: 18 }}>
          {generateWeeklyBriefing()}
        </Text>
        {moneyLeaks.topPlaybookActions[0] ? (
          <Text style={{ fontSize: 11, fontWeight: "700", color: c.accentText }}>
            ↳ {moneyLeaks.topPlaybookActions[0].title}
          </Text>
        ) : null}
        <View style={{ marginTop: 2 }}>
          <Button
            title={t("ai.askCopilot")}
            compact
            onPress={() => router.push("/modals/ai-copilot")}
          />
        </View>
      </Card>

      {/* Hero Skia 3-Ring Financial Pulse Orb */}
      <Card>
        <FinancialPulseOrb
          freeCashBrl={cashflowSummary.available_checking_cash_brl ?? 0}
          reserveBrl={cashflowSummary.liquid_emergency_reserve_brl}
          reserveTargetMonths={meta.emergencyTargetMonths}
          reserveCoverageMonths={reserveMonths}
          creditLimitBrl={cashflowSummary.credit_card_limit_brl ?? 0}
          creditUsedBrl={cashflowSummary.credit_card_used_brl ?? 0}
          monthlySurplusBrl={cashflowSummary.monthly_investable_surplus_brl}
          trafficLight={light}
          hasUserData={hasUserData}
          lang={lang}
        />

        <View
          style={{
            flexDirection: "row",
            justifyContent: "space-between",
            marginTop: 14,
            paddingTop: 12,
            borderTopWidth: 1,
            borderTopColor: c.borderSubtle,
          }}
        >
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 10, color: c.textMuted }}>{t("pulse.portfolio")}</Text>
            <MoneyText value={totalPortfolioBrl} style={{ fontSize: 14, fontWeight: "800", marginTop: 2 }} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 10, color: c.textMuted }}>{t("pulse.creditAvail")}</Text>
            <MoneyText value={creditAvail} style={{ fontSize: 14, fontWeight: "800", color: c.cyan, marginTop: 2 }} />
          </View>
          <View style={{ flex: 1, alignItems: "flex-end" }}>
            <Text style={{ fontSize: 10, color: c.textMuted }}>{t("pulse.surplus")}</Text>
            <MoneyText
              value={cashflowSummary.monthly_investable_surplus_brl}
              style={{ fontSize: 14, fontWeight: "800", color: c.accentText, marginTop: 2 }}
            />
          </View>
        </View>

        <View style={{ flexDirection: "row", gap: 8, marginTop: 12 }}>
          <Button
            title={t("pulse.canIBuyBtn")}
            compact
            style={{ flex: 1 }}
            onPress={() => router.push("/modals/can-i-buy")}
          />
          <Button
            title={t("pulse.importBtn")}
            variant="outline"
            compact
            style={{ flex: 1 }}
            onPress={() => router.push("/modals/import-hub")}
          />
        </View>
      </Card>

      {/* Zero-Mock Onboarding Strip when Vault is Empty */}
      {!hasUserData && (
        <Card variant="accent">
          <Text style={{ fontSize: 15, fontWeight: "800", color: c.textPrimary }}>
            {t("pulse.onboardingTitle")}
          </Text>
          <Text style={{ fontSize: 12, color: c.textSecondary, marginTop: 4, lineHeight: 18 }}>
            {t("pulse.onboardingBody")}
          </Text>
          <View style={{ flexDirection: "row", gap: 8, marginTop: 12 }}>
            <Button
              title={t("pulse.addAccountBtn")}
              compact
              onPress={() => router.push("/(tabs)/control")}
            />
            <Button
              title={t("pulse.importBtn")}
              variant="outline"
              compact
              onPress={() => router.push("/modals/import-hub")}
            />
          </View>
        </Card>
      )}

      {/* Upcoming Bills & Credit Card Cycles Radar */}
      {(upcomingBills.length > 0 || cardCycles.length > 0) && (
        <Card style={{ gap: 10 }}>
          <Text style={{ fontSize: 14, fontWeight: "800", color: c.textPrimary }}>
            {t("pulse.upcomingTitle")}
          </Text>
          {cardCycles.map((card) => (
            <View
              key={card.account_id}
              style={{
                backgroundColor: c.bgElevated,
                borderRadius: 12,
                padding: 10,
                borderWidth: 1,
                borderColor: c.borderSubtle,
                flexDirection: "row",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 13, fontWeight: "700", color: c.textPrimary }}>
                  {card.account_name} · {card.cycle_label}
                </Text>
                <Text style={{ fontSize: 11, color: c.textMuted, marginTop: 2 }}>
                  {t("control.bestBuyDay")}: {card.best_purchase_day} · {t("control.dueIn")}: {card.days_until_due}d
                </Text>
              </View>
              <View style={{ alignItems: "flex-end" }}>
                <MoneyText value={card.used_brl} style={{ fontSize: 13, fontWeight: "800", color: c.amber }} />
                <Text style={{ fontSize: 10, color: c.textMuted }}>{card.utilization_pct}%</Text>
              </View>
            </View>
          ))}

          {upcomingBills.slice(0, 4).map((item) => (
            <View
              key={item.bill.id}
              style={{
                backgroundColor: c.bgElevated,
                borderRadius: 12,
                padding: 10,
                borderWidth: 1,
                borderColor: item.is_overdue ? c.rose : item.is_due_soon ? c.amber : c.borderSubtle,
                flexDirection: "row",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 8,
              }}
            >
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 13, fontWeight: "700", color: c.textPrimary }}>
                  {item.bill.title}
                </Text>
                <Text style={{ fontSize: 11, color: item.is_overdue ? c.rose : c.textMuted }}>
                  {item.due_date_iso} • {item.bill.category}
                </Text>
              </View>
              <MoneyText value={item.bill.amount_brl} style={{ fontSize: 13, fontWeight: "800" }} />
              {!item.is_paid_this_month ? (
                <Button
                  title={t("pulse.markPaid")}
                  compact
                  variant="secondary"
                  onPress={() => markBillPaid(item.bill.id)}
                />
              ) : (
                <Badge label="PAID" tone="accent" />
              )}
            </View>
          ))}
        </Card>
      )}

      {/* Interactive 12-Month Kinetic Runway Scrubber */}
      <Card style={{ gap: 8 }}>
        <Text style={{ fontSize: 14, fontWeight: "800", color: c.textPrimary }}>
          {t("pulse.runwayTitle")}
        </Text>
        <Text style={{ fontSize: 11, color: c.textMuted }}>{t("pulse.runwayHint")}</Text>
        <RunwayScrubberChart data={runway12m} lang={lang} onScrubStateChange={setIsScrubbing} />
      </Card>

      {/* Budget Envelopes Pace */}
      {envelopeEvals.length > 0 && (
        <Card style={{ gap: 10 }}>
          <Text style={{ fontSize: 14, fontWeight: "800", color: c.textPrimary }}>
            {t("pulse.envelopesTitle")}
          </Text>
          <EnvelopeBurnRings evaluations={envelopeEvals} />
        </Card>
      )}

      {/* Recent Decisions */}
      {decisions.length > 0 && (
        <Card style={{ gap: 8 }}>
          <Text style={{ fontSize: 14, fontWeight: "800", color: c.textPrimary }}>
            {lang === "pt" ? "Decisões Recentes" : "Recent Decisions"}
          </Text>
          {decisions.slice(0, 3).map((dec) => (
            <View
              key={dec.id}
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                alignItems: "center",
                paddingVertical: 6,
                borderBottomWidth: 1,
                borderBottomColor: c.borderSubtle,
              }}
            >
              <View style={{ flex: 1, paddingRight: 8 }}>
                <Text numberOfLines={1} style={{ fontSize: 13, fontWeight: "700", color: c.textPrimary }}>
                  {dec.title}
                </Text>
                <Text style={{ fontSize: 11, color: c.textMuted }}>
                  Score {dec.review_score}/100 • {dec.personal_decision}
                </Text>
              </View>
              <MoneyText value={dec.amount_brl} style={{ fontSize: 12, fontWeight: "700" }} />
            </View>
          ))}
        </Card>
      )}
    </ScrollView>
  );
}
