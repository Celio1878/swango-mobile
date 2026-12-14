import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import React, { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CashflowSankeySkia } from "../../src/components/skia/CashflowSankeySkia";
import { MonteCarloFanSkia } from "../../src/components/skia/MonteCarloFanSkia";
import { NetWorthAndHealthSkia } from "../../src/components/skia/NetWorthAndHealthSkia";
import { SpendHeatmapSkia } from "../../src/components/skia/SpendHeatmapSkia";
import { VarianceWaterfallSkia } from "../../src/components/skia/VarianceWaterfallSkia";
import {
  Badge,
  Button,
  Card,
  Chip,
  MoneyText,
  ScreenHeader,
  SegmentedControl,
} from "../../src/components/ui";
import { useAi } from "../../src/context/AiContext";
import { useVault } from "../../src/context/VaultContext";
import { runMonteCarloRunway } from "../../src/engines/dataScience";
import {
  runMobileAnomalyDetection,
  runMobileForecast,
  runMobileRegimeClustering,
} from "../../src/engines/localMl";
import { useTheme } from "../../src/theme/ThemeContext";
import { RADII } from "../../src/theme/tokens";

type InsightSegment = "flow" | "montecarlo" | "mllab" | "leaks" | "health";

export default function InsightsScreen() {
  const { t, i18n } = useTranslation();
  const { theme } = useTheme();
  const c = theme.colors;
  const insets = useSafeAreaInsets();
  const lang: "en" | "pt" = i18n.language?.startsWith("pt") ? "pt" : "en";

  const {
    cashflowSummary,
    entries,
    goals,
    marketCatalog,
    macroBenchmarks,
    sankeyData,
    heatmapData,
    varianceData,
    healthAndNetWorth,
    moneyLeaks,
  } = useVault();
  const { activeProviderLabel } = useAi();

  const [segment, setSegment] = useState<InsightSegment>("flow");
  const [isScrubbing, setIsScrubbing] = useState(false);

  // What-If Monte Carlo Sliders
  const [savingsBoost, setSavingsBoost] = useState(0);
  const [incomeShockPct, setIncomeShockPct] = useState(0);
  const [oneTimePurchase, setOneTimePurchase] = useState(0);

  const monteCarlo = useMemo(
    () =>
      runMonteCarloRunway({
        cashflow: cashflowSummary,
        goals,
        monthlySavingsBoostBrl: savingsBoost,
        incomeShockPct,
        oneTimePurchaseBrl: oneTimePurchase,
        cdiAnnualPct: macroBenchmarks.cdi_annual_pct,
        pathsCount: 1000,
      }),
    [
      cashflowSummary,
      goals,
      savingsBoost,
      incomeShockPct,
      oneTimePurchase,
      macroBenchmarks.cdi_annual_pct,
    ]
  );

  const mlForecast = useMemo(() => {
    const target = marketCatalog[0];
    if (!target || target.price_history_12m.length < 4) return null;
    try {
      return runMobileForecast(target.ticker, target.price_history_12m, 6);
    } catch {
      return null;
    }
  }, [marketCatalog]);

  const mlClusters = useMemo(() => {
    if (marketCatalog.length < 3) return null;
    try {
      return runMobileRegimeClustering(marketCatalog);
    } catch {
      return null;
    }
  }, [marketCatalog]);

  const mlCashflowAnomalies = useMemo(
    () => runMobileAnomalyDetection({ mode: "cashflow", entries }),
    [entries]
  );

  const segments = [
    { key: "flow" as const, label: t("insights.segFlow") },
    { key: "montecarlo" as const, label: t("insights.segMonteCarlo") },
    { key: "mllab" as const, label: lang === "pt" ? "ML Lab" : "ML Lab" },
    { key: "leaks" as const, label: t("insights.segLeaks") },
    { key: "health" as const, label: t("insights.segHealth") },
  ];

  return (
    <ScrollView
      scrollEnabled={!isScrubbing}
      style={{ flex: 1, backgroundColor: c.bgCanvas }}
      contentContainerStyle={{
        paddingTop: insets.top + 12,
        paddingHorizontal: 16,
        paddingBottom: 115,
        gap: 14,
      }}
    >
      <ScreenHeader
        title={t("insights.title")}
        subtitle={`${activeProviderLabel} · ${t("insights.subtitle")}`}
      />

      <SegmentedControl options={segments} value={segment} onChange={setSegment} />

      {segment === "flow" && (
        <>
          <Card style={{ gap: 10 }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
              <Text style={{ fontSize: 14, fontWeight: "800", color: c.textPrimary }}>
                {t("insights.sankeyTitle")}
              </Text>
              <MoneyText value={sankeyData.totalInflowBrl} style={{ fontSize: 13, fontWeight: "800", color: c.accent }} />
            </View>
            {sankeyData.totalInflowBrl <= 0 ? (
              <Text style={{ fontSize: 12, color: c.textMuted }}>
                {lang === "pt"
                  ? "Importe seu extrato ou registre entradas no botão + para ver para onde vai sua renda."
                  : "Import a statement or tap + to see where your income goes."}
              </Text>
            ) : (
              <CashflowSankeySkia data={sankeyData} />
            )}
          </Card>

          <Card style={{ gap: 10 }}>
            <Text style={{ fontSize: 14, fontWeight: "800", color: c.textPrimary }}>
              {t("insights.heatmapTitle")}
            </Text>
            <SpendHeatmapSkia data={heatmapData} lang={lang} />
          </Card>
        </>
      )}

      {segment === "montecarlo" && (
        <>
          <Card style={{ gap: 10 }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
              <Text style={{ fontSize: 14, fontWeight: "800", color: c.textPrimary }}>
                {t("insights.monteCarloTitle")}
              </Text>
              <Badge
                label={lang === "pt" ? "1.000 CENÁRIOS" : "1,000 PATHS"}
                tone="accent"
              />
            </View>
            <MonteCarloFanSkia
              result={monteCarlo}
              lang={lang}
              onScrubStateChange={setIsScrubbing}
            />
          </Card>

          <Card style={{ gap: 10 }}>
            <Text style={{ fontSize: 13, fontWeight: "800", color: c.textPrimary }}>
              {lang === "pt" ? "Simulador de Cenários" : "Scenario Simulator"}
            </Text>

            <View style={{ gap: 6 }}>
              <Text style={{ fontSize: 11, color: c.textSecondary }}>{t("insights.whatIfBoost")}</Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                {[0, 300, 750, 1500, 3000].map((v) => (
                  <Chip key={v} label={`+R$ ${v}`} selected={savingsBoost === v} onPress={() => setSavingsBoost(v)} />
                ))}
              </View>
            </View>

            <View style={{ gap: 6 }}>
              <Text style={{ fontSize: 11, color: c.textSecondary }}>{t("insights.whatIfShock")}</Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                {[-30, -15, 0, 15].map((pct) => (
                  <Chip key={pct} label={`${pct > 0 ? "+" : ""}${pct}%`} selected={incomeShockPct === pct} onPress={() => setIncomeShockPct(pct)} />
                ))}
              </View>
            </View>

            <View style={{ gap: 6 }}>
              <Text style={{ fontSize: 11, color: c.textSecondary }}>{t("insights.whatIfPurchase")}</Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                {[0, 1000, 3000, 8000].map((v) => (
                  <Chip key={v} label={`-R$ ${v}`} selected={oneTimePurchase === v} onPress={() => setOneTimePurchase(v)} />
                ))}
              </View>
            </View>

            <Button
              title={t("ai.askCopilot")}
              compact
              onPress={() =>
                router.push({
                  pathname: "/modals/ai-copilot",
                  params: {
                    seedPrompt:
                      lang === "pt"
                        ? `Simulei poupança extra de R$ ${savingsBoost} e variação de renda de ${incomeShockPct}% (saldo esperado R$ ${monteCarlo.p50EndingCashBrl.toFixed(0)}). O que ajustar?`
                        : `I simulated +R$ ${savingsBoost}/mo extra savings and ${incomeShockPct}% income change (expected end R$ ${monteCarlo.p50EndingCashBrl.toFixed(0)}). What should I adjust?`,
                  },
                })
              }
            />
          </Card>
        </>
      )}

      {segment === "leaks" && (
        <>
          <Card style={{ gap: 10 }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
              <Text style={{ fontSize: 14, fontWeight: "800", color: c.textPrimary }}>
                {t("insights.leaksTitle")}
              </Text>
              <MoneyText
                value={moneyLeaks.totalRecoverableMonthlyBrl}
                prefix="+"
                style={{ fontSize: 13, fontWeight: "900", color: c.accent }}
              />
            </View>

            {moneyLeaks.topLeaks.length === 0 ? (
              <Text style={{ fontSize: 12, color: c.textMuted }}>
                {lang === "pt"
                  ? "Nenhum vazamento ou inflação de assinaturas detectado até o momento."
                  : "Zero subscription creep or micro-spending leaks detected so far."}
              </Text>
            ) : (
              moneyLeaks.topLeaks.map((lk) => (
                <View
                  key={lk.id}
                  style={{
                    backgroundColor: c.bgElevated,
                    borderRadius: RADII.md,
                    padding: 10,
                    borderWidth: 1,
                    borderColor: lk.severity === "HIGH" ? c.rose : c.amber,
                    flexDirection: "row",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 8,
                  }}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 13, fontWeight: "800", color: c.textPrimary }}>
                      {lk.title}
                    </Text>
                    <Text style={{ fontSize: 11, color: c.textMuted }}>{lk.detail}</Text>
                  </View>
                  <MoneyText value={lk.monthlyImpactBrl} style={{ fontSize: 13, fontWeight: "800", color: c.rose }} />
                </View>
              ))
            )}

            {moneyLeaks.topPlaybookActions.map((act) => (
              <View
                key={act.id}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 8,
                  backgroundColor: c.accentSoft,
                  padding: 9,
                  borderRadius: RADII.sm,
                }}
              >
                <Ionicons name="checkmark-circle" size={16} color={c.accent} />
                <Text style={{ fontSize: 12, color: c.textPrimary, flex: 1 }}>
                  {act.title} (+R$ {act.estimatedMonthlySavingsBrl.toFixed(0)}/m)
                </Text>
              </View>
            ))}

            <Button
              title={t("ai.askCopilot")}
              variant="secondary"
              compact
              onPress={() =>
                router.push({
                  pathname: "/modals/ai-copilot",
                  params: {
                    seedPrompt:
                      lang === "pt"
                        ? "Analise meus vazamentos de dinheiro e como recuperar caixa este mês."
                        : "Audit my money leaks and explain how to recover cash this month.",
                  },
                })
              }
            />
          </Card>

          <Card style={{ gap: 10 }}>
            <Text style={{ fontSize: 14, fontWeight: "800", color: c.textPrimary }}>
              {t("insights.waterfallTitle")}
            </Text>
            <VarianceWaterfallSkia data={varianceData} lang={lang} />
          </Card>
        </>
      )}

      {segment === "mllab" && (
        <>
          <Card style={{ gap: 10 }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
              <Text style={{ fontSize: 14, fontWeight: "800", color: c.textPrimary }}>
                {lang === "pt" ? "Previsão Walk-Forward & Cone EWMA" : "Walk-Forward Forecast & EWMA Cone"}
              </Text>
              <Badge label={mlForecast ? mlForecast.selectedModel : "On-Device ML"} tone="accent" />
            </View>
            {mlForecast ? (
              <View style={{ gap: 6 }}>
                <Text style={{ fontSize: 12, color: c.textSecondary }}>
                  {`${mlForecast.ticker} · Split ${mlForecast.trainSamples}/${mlForecast.testSamples} · Ridge RMSE R$ ${mlForecast.ridgeRmseBrl} · Vol ${mlForecast.ewmaVolPct}%`}
                </Text>
                {mlForecast.cone.slice(0, 4).map((pt) => (
                  <Text key={pt.label} style={{ fontSize: 11, color: c.textMuted }}>
                    {`${pt.label}: P10 R$ ${pt.p10Brl.toFixed(2)} | P50 R$ ${pt.p50Brl.toFixed(2)} | P90 R$ ${pt.p90Brl.toFixed(2)}`}
                  </Text>
                ))}
                <Button
                  title={lang === "pt" ? "Explicar Previsão com LLM" : "Explain Forecast with LLM"}
                  variant="secondary"
                  compact
                  onPress={() =>
                    router.push({
                      pathname: "/modals/ai-copilot",
                      params: {
                        seedPrompt:
                          lang === "pt"
                            ? `Explique o cone estatístico de ${mlForecast.ticker} (RMSE R$ ${mlForecast.ridgeRmseBrl}, vol EWMA ${mlForecast.ewmaVolPct}%, P50 final R$ ${mlForecast.cone[mlForecast.cone.length - 1]?.p50Brl}).`
                            : `Explain ${mlForecast.ticker} statistical cone (RMSE R$ ${mlForecast.ridgeRmseBrl}, EWMA vol ${mlForecast.ewmaVolPct}%, ending P50 R$ ${mlForecast.cone[mlForecast.cone.length - 1]?.p50Brl}).`,
                      },
                    })
                  }
                />
              </View>
            ) : (
              <Text style={{ fontSize: 12, color: c.textMuted }}>
                {lang === "pt"
                  ? "Recarregue mercados na aba Mercados para habilitar previsões locais."
                  : "Reload markets in the Markets tab to enable local forecasts."}
              </Text>
            )}
          </Card>

          <Card style={{ gap: 10 }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
              <Text style={{ fontSize: 14, fontWeight: "800", color: c.textPrimary }}>
                {lang === "pt" ? "Clusters K-Means de Regime" : "K-Means Regime Clusters"}
              </Text>
              {mlClusters && <Badge label={`Sil ${mlClusters.silhouetteScore}`} tone="cyan" />}
            </View>
            {mlClusters ? (
              <View style={{ gap: 8 }}>
                {mlClusters.clusters.map((cl) => (
                  <View key={cl.clusterId} style={{ backgroundColor: c.bgElevated, padding: 10, borderRadius: RADII.md, gap: 2 }}>
                    <Text style={{ fontSize: 12, fontWeight: "800", color: c.textPrimary }}>
                      {cl.label} ({cl.members.join(", ")})
                    </Text>
                    <Text style={{ fontSize: 11, color: c.textMuted }}>
                      {`Ret ${cl.avgReturn12mPct}% · Vol ${cl.avgVolPct}% · DY ${cl.avgDy12mPct}%`}
                    </Text>
                  </View>
                ))}
              </View>
            ) : (
              <Text style={{ fontSize: 12, color: c.textMuted }}>
                {lang === "pt"
                  ? "Necessário ao menos 3 ativos em cache para K-Means."
                  : "Need at least 3 cached assets to run K-Means clustering."}
              </Text>
            )}
          </Card>

          <Card style={{ gap: 8 }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
              <Text style={{ fontSize: 14, fontWeight: "800", color: c.textPrimary }}>
                {lang === "pt" ? "Anomalias MAD no Caixa" : "Cashflow MAD Anomalies"}
              </Text>
              <Badge label={`${mlCashflowAnomalies.anomaliesCount}`} tone={mlCashflowAnomalies.anomaliesCount > 0 ? "amber" : "accent"} />
            </View>
            {mlCashflowAnomalies.flagged.length === 0 ? (
              <Text style={{ fontSize: 12, color: c.textMuted }}>
                {lang === "pt" ? "Nenhuma anomalia estatística no fluxo atual." : "No statistical outliers detected in cashflow."}
              </Text>
            ) : (
              mlCashflowAnomalies.flagged.slice(0, 4).map((f, idx) => (
                <Text key={idx} style={{ fontSize: 11, color: c.textSecondary }}>
                  • {f.label}: {f.reason}
                </Text>
              ))
            )}
          </Card>
        </>
      )}

      {segment === "health" && (
        <Card style={{ gap: 10 }}>
          <Text style={{ fontSize: 14, fontWeight: "800", color: c.textPrimary }}>
            {t("insights.healthTitle")}
          </Text>
          <NetWorthAndHealthSkia data={healthAndNetWorth} lang={lang} />
        </Card>
      )}
    </ScrollView>
  );
}
