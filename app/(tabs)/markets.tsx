import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import React, { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, Text, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  AllocationBarsSkia,
  AssetRadarSkia,
  NormalizedCompareSkia,
} from "../../src/components/skia/MarketChartsSkia";
import {
  AppKeyboardToolbar,
  Badge,
  Button,
  Card,
  Chip,
  DataProvenanceBadge,
  Input,
  MoneyText,
  ScreenHeader,
} from "../../src/components/ui";
import { useAi } from "../../src/context/AiContext";
import { useVault } from "../../src/context/VaultContext";
import { classifyTickerAssetClass } from "../../src/engines/catalog";
import { compareAssets } from "../../src/engines/marketCashflow";
import { evaluatePreTradeRisk } from "../../src/engines/quantRisk";
import { evaluateStressAndDca } from "../../src/engines/stressTest";
import { simulatePreTradeTax } from "../../src/engines/taxSimulator";
import type { SwanGoReportData } from "../../src/engines/types";
import { formatPct } from "../../src/lib/formatters";
import { currentMonthKey } from "../../src/storage/localVault";
import { useTheme } from "../../src/theme/ThemeContext";
import { RADII } from "../../src/theme/tokens";

export default function MarketsScreen() {
  const { t, i18n } = useTranslation();
  const { theme } = useTheme();
  const c = theme.colors;
  const insets = useSafeAreaInsets();
  const lang: "en" | "pt" = i18n.language?.startsWith("pt") ? "pt" : "en";

  const {
    holdings,
    trades,
    marketCatalog,
    macroBenchmarks,
    pipelineHealth,
    compareTickers,
    cashflowSummary,
    meta,
    canEditFinancials,
    addOrUpdateHolding,
    removeHolding,
    setCompareTickers,
    refreshMarketQuotes,
  } = useVault();

  const { generateResearchDossier } = useAi();

  const [tickerInput, setTickerInput] = useState("");
  const [holdingQty, setHoldingQty] = useState("");
  const [holdingCost, setHoldingCost] = useState("");
  const [loadingQuotes, setLoadingQuotes] = useState(false);
  const [quantAmount, setQuantAmount] = useState("2500");
  const [reportLoading, setReportLoading] = useState(false);
  const [studioReport, setStudioReport] = useState<SwanGoReportData | null>(null);

  const handleTrackTicker = async () => {
    const clean = tickerInput.trim().toUpperCase();
    if (!clean) return;
    setLoadingQuotes(true);
    try {
      const nextList = Array.from(new Set([...compareTickers, clean])).slice(-6);
      setCompareTickers(nextList);
      await refreshMarketQuotes(nextList);
      setTickerInput("");
    } finally {
      setLoadingQuotes(false);
    }
  };

  const handleSaveHolding = async () => {
    if (!canEditFinancials) return;
    const clean = tickerInput.trim().toUpperCase();
    const qty = Number.parseFloat(holdingQty.replace(",", ".")) || 0;
    const cost = Number.parseFloat(holdingCost.replace(",", ".")) || 0;
    if (!clean || qty <= 0) return;
    const live = marketCatalog.find((a) => a.ticker === clean)?.close_price_brl || cost;
    addOrUpdateHolding({
      ticker: clean,
      asset_class: classifyTickerAssetClass(clean),
      sector: marketCatalog.find((a) => a.ticker === clean)?.sector || "Portfolio",
      quantity: qty,
      avg_cost_brl: cost > 0 ? cost : live,
      current_price_brl: live > 0 ? live : cost,
      source_type: "manual",
    });
    const nextList = Array.from(new Set([...compareTickers, clean])).slice(-6);
    setCompareTickers(nextList);
    setTickerInput("");
    setHoldingQty("");
    setHoldingCost("");
    void refreshMarketQuotes([clean]);
  };

  const comparedAssets = useMemo(() => {
    const map = new Map(marketCatalog.map((a) => [a.ticker.toUpperCase(), a]));
    return compareTickers.map((tk) => map.get(tk.toUpperCase())).filter((x): x is NonNullable<typeof x> => Boolean(x));
  }, [marketCatalog, compareTickers]);

  const compareResult = useMemo(
    () => compareAssets(compareTickers, marketCatalog, macroBenchmarks),
    [compareTickers, marketCatalog, macroBenchmarks]
  );

  const primaryAsset = comparedAssets[0];
  const proposedVal = Math.max(100, Number.parseFloat(quantAmount.replace(",", ".")) || 2500);

  const preTradeRisk = useMemo(() => {
    if (!primaryAsset) return null;
    return evaluatePreTradeRisk({
      proposedAsset: primaryAsset,
      proposedAmountBrl: proposedVal,
      holdings,
      catalog: marketCatalog,
      cdiAnnualPct: macroBenchmarks.cdi_annual_pct,
    });
  }, [primaryAsset, proposedVal, holdings, marketCatalog, macroBenchmarks.cdi_annual_pct]);

  const preTradeTax = useMemo(() => {
    if (!primaryAsset) return null;
    const sharePrice = Math.max(1, primaryAsset.close_price_brl);
    return simulatePreTradeTax({
      ticker: primaryAsset.ticker,
      assetClass: primaryAsset.asset_class,
      side: "SELL",
      quantity: Math.max(1, Math.round(proposedVal / sharePrice)),
      proposedPriceBrl: sharePrice,
      avgCostBrl: sharePrice * 0.9,
      competenceMonth: currentMonthKey(),
      existingMonthTrades: trades,
    });
  }, [primaryAsset, proposedVal, trades]);

  const stressResult = useMemo(() => {
    if (!primaryAsset) return null;
    return evaluateStressAndDca({
      ticker: primaryAsset.ticker,
      assetClass: primaryAsset.asset_class,
      proposedAmountBrl: proposedVal,
      assetVolatilityPct: primaryAsset.risk_metrics?.annualized_volatility_pct,
      cashflow: cashflowSummary,
      holdings,
      cdiAnnualPct: macroBenchmarks.cdi_annual_pct,
    });
  }, [primaryAsset, proposedVal, cashflowSummary, holdings, macroBenchmarks.cdi_annual_pct]);

  const allocationActual = useMemo(() => {
    const sums = { STOCK: 0, FII: 0, ETF: 0, BDR: 0, CRYPTO: 0, US_STOCK: 0 };
    let total = 0;
    for (const h of holdings) {
      const val = Math.max(0, h.quantity * h.current_price_brl);
      sums[h.asset_class] += val;
      total += val;
    }
    if (total <= 0) return sums;
    return {
      STOCK: (sums.STOCK / total) * 100,
      FII: (sums.FII / total) * 100,
      ETF: (sums.ETF / total) * 100,
      BDR: (sums.BDR / total) * 100,
      CRYPTO: (sums.CRYPTO / total) * 100,
      US_STOCK: (sums.US_STOCK / total) * 100,
    };
  }, [holdings]);

  const handleGenerateReport = async () => {
    setReportLoading(true);
    try {
      const targetTicker = primaryAsset?.ticker || compareTickers[0] || "ORCAMENTO";
      const res = await generateResearchDossier({
        ticker: targetTicker,
        asset: primaryAsset,
      });
      setStudioReport({
        ...res.report,
        model_used: res.modelUsed,
        critic: { score: res.critic.score, passed: res.critic.passed },
      });
    } finally {
      setReportLoading(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.bgCanvas }}>
      <KeyboardAwareScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{
          paddingTop: insets.top + 12,
          paddingHorizontal: 16,
          paddingBottom: 120,
          gap: 14,
        }}
        bottomOffset={36}
      >
        <ScreenHeader
          title={t("markets.title")}
          subtitle={`SELIC ${macroBenchmarks.selic_annual_pct || "—"}% · CDI ${macroBenchmarks.cdi_annual_pct || "—"}% · USD ${macroBenchmarks.ptax_usd_brl || "—"}`}
          rightSlot={
            <Pressable
              onPress={() => router.push("/modals/market-reload" as never)}
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 6,
                paddingHorizontal: 11,
                height: 36,
                borderRadius: RADII.full,
                backgroundColor: c.accentSoft,
                borderWidth: 1,
                borderColor: c.accent,
              }}
            >
              <Ionicons name="refresh-outline" size={16} color={c.accent} />
              <Text style={{ fontSize: 12, fontWeight: "700", color: c.accent }}>
                {lang === "pt" ? "Recarregar" : "Reload"}
              </Text>
            </Pressable>
          }
        />

        <DataProvenanceBadge health={pipelineHealth} />

        {/* Track Ticker + Add Manual Position */}
        <Card style={{ gap: 10 }}>
          <Input
            label={t("markets.trackPlaceholder")}
            value={tickerInput}
            onChangeText={setTickerInput}
            autoCapitalize="characters"
            placeholder="WEGE3, MXRF11, BOVA11, BTC, AAPL"
          />
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Button
              title={t("markets.trackBtn")}
              onPress={handleTrackTicker}
              loading={loadingQuotes}
              style={{ flex: 1 }}
              compact
            />
            <Button
              title={t("pulse.canIBuyBtn")}
              variant="secondary"
              onPress={() =>
                router.push({
                  pathname: "/modals/can-i-buy",
                  params: { ticker: tickerInput.trim().toUpperCase() || primaryAsset?.ticker || "" },
                })
              }
              style={{ flex: 1 }}
              compact
            />
          </View>
          <View style={{ flexDirection: "row", gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Input label={lang === "pt" ? "Qtd (Posição)" : "Qty"} value={holdingQty} onChangeText={setHoldingQty} keyboardType="decimal-pad" placeholder="10" />
            </View>
            <View style={{ flex: 1 }}>
              <Input label={lang === "pt" ? "Preço médio (R$)" : "Avg Cost"} value={holdingCost} onChangeText={setHoldingCost} keyboardType="decimal-pad" placeholder="0.00" />
            </View>
          </View>
          <Button
            title={lang === "pt" ? "Adicionar à Carteira" : "Add Holding"}
            variant="outline"
            compact
            disabled={!canEditFinancials || !tickerInput.trim() || !holdingQty.trim()}
            onPress={handleSaveHolding}
          />
        </Card>

        {/* Active Compare Chips */}
        {compareTickers.length > 0 && (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
            {compareTickers.map((tk) => (
              <Chip
                key={tk}
                label={`${tk} ✕`}
                selected
                onPress={() => setCompareTickers(compareTickers.filter((x) => x !== tk))}
              />
            ))}
          </View>
        )}

        {/* Skia 6-Asset Comparator */}
        <Card style={{ gap: 12 }}>
          <Text style={{ fontSize: 14, fontWeight: "800", color: c.textPrimary }}>
            {t("markets.compareTitle")}
          </Text>
          {compareResult.series.length === 0 ? (
            <Text style={{ fontSize: 12, color: c.textMuted }}>
              {lang === "pt"
                ? "Digite até 6 ativos (ex: WEGE3, HGLG11, BTC, NVDA) para comparar curva normalizada e radar fundamentalista."
                : "Track up to 6 tickers to compare normalized curves and fundamentalist radar."}
            </Text>
          ) : (
            <>
              <NormalizedCompareSkia series={compareResult.series} />
              <AssetRadarSkia series={compareResult.series} />
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                <Badge label={`Top Quality: ${compareResult.best_quality_ticker}`} tone="accent" />
                <Badge label={`Top Income: ${compareResult.best_income_ticker}`} tone="cyan" />
                <Badge label={`Valuation: ${compareResult.best_valuation_ticker}`} tone="neutral" />
              </View>
              <Button
                title={lang === "pt" ? "Explicar Comparativo com IA Local" : "Explain Comparison with Local LLM"}
                variant="secondary"
                compact
                onPress={() =>
                  router.push({
                    pathname: "/modals/ai-copilot",
                    params: {
                      seedPrompt:
                        lang === "pt"
                          ? `Explique o comparativo de risco-retorno para ${compareResult.series.map((s) => `${s.ticker} (${s.total_return_12m_pct.toFixed(1)}%, vol ${s.annualized_volatility_pct.toFixed(1)}%)`).join(", ")} sob a CVM Res. 20.`
                          : `Interpret risk-return comparison for ${compareResult.series.map((s) => `${s.ticker} (${s.total_return_12m_pct.toFixed(1)}%, vol ${s.annualized_volatility_pct.toFixed(1)}%)`).join(", ")} under CVM Res. 20.`,
                    },
                  })
                }
              />
            </>
          )}
        </Card>

        {/* Portfolio Holdings & Allocation */}
        <Card style={{ gap: 10 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <Text style={{ fontSize: 14, fontWeight: "800", color: c.textPrimary }}>
              {t("markets.holdingsTitle")}
            </Text>
            <Button title={t("pulse.importBtn")} variant="secondary" compact onPress={() => router.push("/modals/import-hub")} />
          </View>
          {holdings.length === 0 ? (
            <Text style={{ fontSize: 12, color: c.textMuted }}>
              {lang === "pt"
                ? "Carteira vazia (R$ 0,00). Adicione uma posição acima ou importe sua planilha B3."
                : "Empty portfolio (R$ 0.00). Add a position above or import B3 XLSX/CSV."}
            </Text>
          ) : (
            <>
              <AllocationBarsSkia actual={allocationActual} target={meta.targetAllocationPct} />
              {holdings.map((h) => (
                <View
                  key={h.ticker}
                  style={{
                    flexDirection: "row",
                    justifyContent: "space-between",
                    alignItems: "center",
                    paddingVertical: 8,
                    borderTopWidth: 1,
                    borderTopColor: c.borderSubtle,
                  }}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 13, fontWeight: "800", color: c.textPrimary }}>
                      {h.ticker} ({h.quantity})
                    </Text>
                    <Text style={{ fontSize: 11, color: c.textMuted }}>
                      {h.asset_class} · PM R$ {h.avg_cost_brl.toFixed(2)}
                    </Text>
                  </View>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                    <MoneyText value={h.quantity * h.current_price_brl} style={{ fontSize: 13, fontWeight: "800" }} />
                    {canEditFinancials && (
                      <Pressable onPress={() => removeHolding(h.ticker)} hitSlop={8}>
                        <Ionicons name="trash-outline" size={15} color={c.textMuted} />
                      </Pressable>
                    )}
                  </View>
                </View>
              ))}
            </>
          )}
        </Card>

        {/* Pre-Trade Quant Risk, Tax & Stress */}
        <Card style={{ gap: 10 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <Text style={{ fontSize: 14, fontWeight: "800", color: c.textPrimary }}>
              {t("markets.quantTitle")}
            </Text>
            <Badge label={lang === "pt" ? "100% Local" : "Local-First"} tone="accent" />
          </View>
          <Input
            label={lang === "pt" ? "Valor da operação simulada (R$)" : "Simulated trade amount (R$)"}
            value={quantAmount}
            onChangeText={setQuantAmount}
            keyboardType="decimal-pad"
          />

          {!primaryAsset ? (
            <Text style={{ fontSize: 12, color: c.textMuted }}>
              {lang === "pt" ? "Rastreie ao menos 1 ativo para simular risco e imposto pré-ordem." : "Track at least 1 asset to run pre-trade simulations."}
            </Text>
          ) : (
            <View style={{ gap: 8 }}>
              {preTradeRisk && (
                <View style={{ backgroundColor: c.bgElevated, padding: 10, borderRadius: RADII.md, gap: 4 }}>
                  <Text style={{ fontSize: 12, fontWeight: "800", color: c.textPrimary }}>
                    {preTradeRisk.risk_verdict} · Vol {preTradeRisk.pre_volatility_pct}% → {preTradeRisk.post_volatility_pct}% · Beta {preTradeRisk.post_beta_vs_ibov}
                  </Text>
                  <Text style={{ fontSize: 11, color: c.textMuted }}>{preTradeRisk.summary}</Text>
                </View>
              )}

              {preTradeTax && (
                <View style={{ backgroundColor: c.bgElevated, padding: 10, borderRadius: RADII.md, gap: 4 }}>
                  <Text style={{ fontSize: 12, fontWeight: "800", color: c.textPrimary }}>
                    IR Estimado: {formatPct(preTradeTax.applicable_tax_rate_pct, 1)} · Headroom R$ {preTradeTax.remaining_exemption_headroom_brl.toFixed(0)}
                  </Text>
                  <Text style={{ fontSize: 11, color: c.textMuted }}>{preTradeTax.exemption_rule}</Text>
                </View>
              )}

              {stressResult && (
                <View style={{ backgroundColor: c.bgElevated, padding: 10, borderRadius: RADII.md, gap: 6 }}>
                  <Text style={{ fontSize: 12, fontWeight: "800", color: c.cyan }}>
                    DCA ({stressResult.dca_comparison.recommended_mode}) · Cap R$ {stressResult.recommended_max_position_brl.toFixed(0)}
                  </Text>
                  {stressResult.scenarios.map((sc) => (
                    <Text key={sc.key} style={{ fontSize: 11, color: c.textSecondary }}>
                      • {sc.label}: -{sc.portfolio_loss_brl.toFixed(0)} R$ ({sc.emergency_reserve_intact ? "Reserve OK" : "Reserve Risk"})
                    </Text>
                  ))}
                </View>
              )}
            </View>
          )}
        </Card>

        {/* Analysis Studio */}
        <Card style={{ gap: 10 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <Text style={{ fontSize: 14, fontWeight: "800", color: c.textPrimary }}>
              {t("markets.studioTitle")}
            </Text>
            <Badge label={lang === "pt" ? "Local · Ilimitado" : "Local · Unlimited"} tone="cyan" />
          </View>
          <Button
            title={lang === "pt" ? "Gerar Dossiê" : "Build Report"}
            loading={reportLoading}
            onPress={handleGenerateReport}
            compact
          />

          {studioReport?.verdict && (
            <View style={{ backgroundColor: c.bgElevated, padding: 12, borderRadius: RADII.md, gap: 6 }}>
              <Text style={{ fontSize: 13, fontWeight: "800", color: c.accent }}>
                {studioReport.ticker} · {studioReport.verdict.conviction_score}/100
              </Text>
              <Text style={{ fontSize: 12, color: c.textPrimary }}>{studioReport.verdict.summary}</Text>
              {studioReport.deep_insights?.map((ins, i) => (
                <Text key={i} style={{ fontSize: 11, color: c.textMuted }}>
                  • {ins.title}: {ins.description}
                </Text>
              ))}
            </View>
          )}
        </Card>
      </KeyboardAwareScrollView>
      <AppKeyboardToolbar />
    </View>
  );
}
