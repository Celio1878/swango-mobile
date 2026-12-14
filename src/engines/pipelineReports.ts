import { computeDeterministicAssetScore } from "./catalog";
import { sha256Hex } from "./crypto";
import { clamp, round } from "./math";
import type {
  AnalyticalVerdict,
  B3AssetSnapshot,
  CanIBuyResult,
  CashflowAnomaly,
  CashflowEntry,
  CashflowSummary,
  CategorySpendSummary,
  DataEngineeringPipelineReport,
  FinanceTrafficLight,
  MacroBenchmarks,
  MonthlyRunwayProjection,
  PersonalDecisionOutcome,
  SwanGoReportData,
} from "./types";

const INSTALLMENT_REGEX = /(?:parc(?:ela)?\s*)?\b(\d{1,2})\s*\/\s*(\d{1,2})\b/i;

export function runDataEngineeringPipeline(
  entries: CashflowEntry[],
  cashflow: CashflowSummary,
  lang: "en" | "pt" = "pt"
): DataEngineeringPipelineReport {
  const isPt = lang === "pt";
  const bronzeChecksum = sha256Hex(
    entries.map((e) => ({
      occurred_on: e.occurred_on,
      entry_type: e.entry_type,
      category: e.category,
      description: e.description,
      amount_brl: e.amount_brl,
      source_type: e.source_type,
    }))
  );
  const ingestedSources = Array.from(new Set(entries.map((e) => e.source_type)));

  const seenFingerprints = new Set<string>();
  const validEntries: CashflowEntry[] = [];
  let deduplicatedDroppedCount = 0;
  const detectedInstallments: Array<{ amountBrl: number; remainingMonths: number }> = [];

  for (const e of entries) {
    const fp = `${e.occurred_on}|${e.entry_type}|${round(e.amount_brl, 2)}|${e.description.trim().toLowerCase()}`;
    if (seenFingerprints.has(fp)) {
      deduplicatedDroppedCount += 1;
      continue;
    }
    seenFingerprints.add(fp);
    validEntries.push(e);

    if (e.entry_type === "expense") {
      const m = e.description.match(INSTALLMENT_REGEX);
      if (m) {
        const currK = Number.parseInt(m[1], 10);
        const totalN = Number.parseInt(m[2], 10);
        if (currK >= 1 && currK <= totalN && totalN <= 48) {
          detectedInstallments.push({
            amountBrl: e.amount_brl,
            remainingMonths: Math.max(0, totalN - currK),
          });
        }
      }
    }
  }

  const catValues = new Map<string, { vals: number[]; isEssential: boolean }>();
  for (const e of validEntries) {
    if (e.entry_type !== "expense") continue;
    const prev = catValues.get(e.category) ?? { vals: [], isEssential: e.is_essential };
    prev.vals.push(e.amount_brl);
    catValues.set(e.category, prev);
  }

  const anomalies: CashflowAnomaly[] = [];
  for (const e of validEntries) {
    if (e.entry_type !== "expense") continue;
    const bucket = catValues.get(e.category);
    if (!bucket || bucket.vals.length < 2) continue;
    const avg = bucket.vals.reduce((a, b) => a + b, 0) / bucket.vals.length;
    if (avg > 0 && e.amount_brl > avg * 2.2) {
      anomalies.push({
        description: e.description,
        category: e.category,
        amount_brl: round(e.amount_brl, 2),
        category_avg_brl: round(avg, 2),
        reason: isPt
          ? `Despesa ${round(e.amount_brl / avg, 1)}x acima da média da categoria "${e.category}".`
          : `Expense ${round(e.amount_brl / avg, 1)}x above category average for "${e.category}".`,
      });
    }
  }

  const dataQualityScore =
    entries.length === 0
      ? 100
      : Math.round(clamp(100 - deduplicatedDroppedCount * 4 - anomalies.length * 5, 50, 100));

  let totalExpenseSum = 0;
  for (const { vals } of catValues.values()) {
    totalExpenseSum += vals.reduce((a, b) => a + b, 0);
  }
  const denom = Math.max(1, totalExpenseSum);

  const categoryBreakdown: CategorySpendSummary[] = Array.from(catValues.entries())
    .map(([category, info]) => {
      const total = info.vals.reduce((a, b) => a + b, 0);
      return {
        category,
        total_brl: round(total, 2),
        share_pct: round((total / denom) * 100, 1),
        is_essential: info.isEssential,
      };
    })
    .sort((a, b) => b.total_brl - a.total_brl);

  const incomeBase = cashflow.monthly_income_brl;
  const existingInst = cashflow.monthly_existing_installments_brl ?? 0;
  const baseCommitted =
    cashflow.monthly_essential_expenses_brl + cashflow.monthly_lifestyle_expenses_brl + existingInst;
  const debtToIncomePct =
    incomeBase > 0 ? round((baseCommitted / incomeBase) * 100, 1) : baseCommitted > 0 ? 100 : 0;

  const creditLimit = cashflow.credit_card_limit_brl ?? 0;
  const creditUsed = Math.max(0, cashflow.credit_card_used_brl ?? 0);
  const creditUtilizationPct = creditLimit > 0 ? round((creditUsed / creditLimit) * 100, 1) : 0;

  let financeTrafficLight: FinanceTrafficLight = "GREEN";
  if (
    cashflow.has_revolving_debt ||
    (incomeBase === 0 &&
      cashflow.liquid_emergency_reserve_brl === 0 &&
      (cashflow.available_checking_cash_brl ?? 0) === 0) ||
    debtToIncomePct > 85 ||
    creditUtilizationPct > 75
  ) {
    financeTrafficLight = "RED";
  } else if (
    debtToIncomePct > 70 ||
    creditUtilizationPct > 50 ||
    cashflow.monthly_investable_surplus_brl <= 0
  ) {
    financeTrafficLight = "YELLOW";
  }

  const monthlyRunway12m: MonthlyRunwayProjection[] = [];
  let runningCash = Math.max(0, cashflow.available_checking_cash_brl ?? 0);

  for (let offset = 1; offset <= 12; offset += 1) {
    const extraInst = detectedInstallments
      .filter((inst) => inst.remainingMonths >= offset)
      .reduce((sum, inst) => sum + inst.amountBrl, 0);
    const committedInstallmentsBrl = round(
      Math.max(0, existingInst * Math.max(0, 1 - (offset - 1) * 0.12)) + extraInst,
      2
    );
    const monthlySurplus = round(
      cashflow.monthly_income_brl -
        cashflow.monthly_essential_expenses_brl -
        cashflow.monthly_lifestyle_expenses_brl -
        committedInstallmentsBrl,
      2
    );
    runningCash = round(Math.max(0, runningCash + monthlySurplus), 2);
    const releasedCredit =
      creditUsed > 0 ? Math.min(creditUsed, offset * Math.max(250, creditUsed / 8)) : 0;
    const availableCreditBrl = round(Math.max(0, creditLimit - (creditUsed - releasedCredit)), 2);
    const light: FinanceTrafficLight =
      monthlySurplus > 0 && !cashflow.has_revolving_debt
        ? "GREEN"
        : runningCash > 0
          ? "YELLOW"
          : "RED";

    monthlyRunway12m.push({
      month_offset: offset,
      month_label: `M+${offset}`,
      committed_installments_brl: committedInstallmentsBrl,
      projected_free_cash_brl: runningCash,
      available_credit_brl: availableCreditBrl,
      traffic_light: light,
    });
  }

  return {
    bronze: {
      raw_records_count: entries.length,
      source_checksum_sha256: bronzeChecksum,
      ingested_sources: ingestedSources,
    },
    silver: {
      valid_records_count: validEntries.length,
      deduplicated_dropped_count: deduplicatedDroppedCount,
      installments_detected_count: detectedInstallments.length,
      anomalies,
      data_quality_score: dataQualityScore,
    },
    gold: {
      monthly_runway_12m: monthlyRunway12m,
      category_breakdown: categoryBreakdown,
      finance_traffic_light: financeTrafficLight,
      debt_to_income_pct: debtToIncomePct,
      credit_utilization_pct: creditUtilizationPct,
    },
  };
}

export function buildLocalFinanceControlReport(params: {
  cashflow: CashflowSummary;
  pipeline: DataEngineeringPipelineReport;
  buyResult?: CanIBuyResult;
  asset?: B3AssetSnapshot;
  macro?: MacroBenchmarks;
  question?: string;
  lang?: "en" | "pt";
}): SwanGoReportData {
  const { cashflow, pipeline, buyResult, asset, macro, question, lang = "pt" } = params;
  const isPt = lang === "pt";
  const cdiPct = macro?.cdi_annual_pct ?? 0;

  if (asset) {
    const m = asset.multiples;
    const score = computeDeterministicAssetScore(m, asset.asset_class, asset.price_change_12m_pct);
    return {
      ticker: asset.ticker,
      filing_version: asset.last_cvm_filing_version,
      cached: false,
      verdict: {
        summary: isPt
          ? `${asset.company_name} (${asset.ticker}) possui cotação de R$ ${asset.close_price_brl.toFixed(2)}, score analítico ${score}/100 e variação em 12m de ${asset.price_change_12m_pct >= 0 ? "+" : ""}${asset.price_change_12m_pct.toFixed(1)}%.`
          : `${asset.company_name} (${asset.ticker}) trades at R$ ${asset.close_price_brl.toFixed(2)}, analytical score ${score}/100, and 12m return ${asset.price_change_12m_pct >= 0 ? "+" : ""}${asset.price_change_12m_pct.toFixed(1)}%.`,
        conviction_score: score,
        key_takeaways: [
          `R$ ${asset.close_price_brl.toFixed(2)} · ${asset.asset_class}`,
          `P/L ${m.p_l ?? "—"} · P/VP ${m.p_vp ?? "—"} · DY 12m ${m.dy_12m_pct.toFixed(2)}%`,
          isPt
            ? `Superávit livre: R$ ${cashflow.monthly_investable_surplus_brl.toFixed(2)}`
            : `Free surplus: R$ ${cashflow.monthly_investable_surplus_brl.toFixed(2)}`,
        ],
      },
      deep_insights: [
        {
          category: isPt ? "Desempenho & Preço" : "Performance & Price",
          title: `${asset.ticker} · 12m`,
          description: isPt
            ? `${asset.price_history_12m.length} observações · foco "${question || "carteira"}".`
            : `${asset.price_history_12m.length} observations · focus "${question || "portfolio"}".`,
          impact_score: 9,
        },
        {
          category: isPt ? "Renda & Benchmark" : "Yield & Benchmark",
          title: `DY ${m.dy_12m_pct.toFixed(2)}% vs CDI ${cdiPct > 0 ? `${cdiPct}%` : "—"}`,
          description: isPt
            ? `Comparação de proventos contra CDI e reserva de emergência.`
            : `Dividend yield comparison against CDI and emergency reserve.`,
          impact_score: 8,
        },
      ],
    };
  }

  const light = buyResult?.finance_traffic_light ?? pipeline.gold.finance_traffic_light;
  const score = buyResult
    ? buyResult.total_buy_score
    : light === "GREEN"
      ? 88
      : light === "YELLOW"
        ? 66
        : 42;

  return {
    ticker: buyResult?.ticker || "ORCAMENTO",
    filing_version: isPt ? "Seus dados financeiros" : "Your financial data",
    cached: false,
    verdict: {
      summary: isPt
        ? `Diagnóstico: ${light} (${score}/100). Sobra mensal R$ ${cashflow.monthly_investable_surplus_brl.toFixed(2)} · Caixa livre R$ ${(cashflow.available_checking_cash_brl ?? 0).toFixed(2)}.`
        : `Diagnostic: ${light} (${score}/100). Monthly surplus R$ ${cashflow.monthly_investable_surplus_brl.toFixed(2)} · Checking cash R$ ${(cashflow.available_checking_cash_brl ?? 0).toFixed(2)}.`,
      conviction_score: score,
      key_takeaways: [
        `DTI ${pipeline.gold.debt_to_income_pct}% · Card ${pipeline.gold.credit_utilization_pct}%`,
        `${pipeline.silver.valid_records_count} entries · ${pipeline.silver.anomalies.length} alerts`,
      ],
    },
    deep_insights: [],
  };
}

export function isAlignedWithReview(
  verdict: AnalyticalVerdict,
  personalDecision: PersonalDecisionOutcome
): boolean {
  if (verdict === "FAVORABLE") {
    return personalDecision === "APPROVE_BUY" || personalDecision === "FOLLOW_TRADE";
  }
  if (verdict === "CAUTION") {
    return (
      personalDecision === "FOLLOW_TRADE" ||
      personalDecision === "WAIT_SURPLUS" ||
      personalDecision === "APPROVE_BUY"
    );
  }
  return personalDecision === "WAIT_SURPLUS" || personalDecision === "SKIP";
}

export function evaluateAnalyticalDecision(params: {
  buyResult?: CanIBuyResult;
  asset?: B3AssetSnapshot;
  cashflow: CashflowSummary;
  lang?: "en" | "pt";
}): {
  review_verdict: AnalyticalVerdict;
  review_score: number;
  review_rationale: string;
  suggested_personal_decision: PersonalDecisionOutcome;
} {
  const { buyResult, asset, cashflow, lang = "pt" } = params;
  const isPt = lang === "pt";

  if (buyResult) {
    const score = buyResult.total_buy_score;
    const light = buyResult.finance_traffic_light;
    if (light === "GREEN" && score >= 76) {
      return {
        review_verdict: "FAVORABLE",
        review_score: score,
        review_rationale: isPt
          ? `Avaliação favorável (${score}/100): orçamento saudável e caixa após compra R$ ${buyResult.available_cash_after_brl.toFixed(2)}.`
          : `Favorable review (${score}/100): healthy budget and post-purchase cash R$ ${buyResult.available_cash_after_brl.toFixed(2)}.`,
        suggested_personal_decision:
          buyResult.purchase_type === "b3_asset" ? "FOLLOW_TRADE" : "APPROVE_BUY",
      };
    }
    if (light === "YELLOW" || (score >= 58 && light !== "RED")) {
      return {
        review_verdict: "CAUTION",
        review_score: score,
        review_rationale: isPt
          ? `Cautela (${score}/100): renda comprometida em ${buyResult.income_commitment_after_pct}%.`
          : `Caution (${score}/100): income commitment at ${buyResult.income_commitment_after_pct}%.`,
        suggested_personal_decision: "WAIT_SURPLUS",
      };
    }
    return {
      review_verdict: "HOLD",
      review_score: score,
      review_rationale: isPt
        ? `Aguardar (${score}/100): orçamento no limite — proteja a reserva.`
        : `Wait (${score}/100): budget over limit — protect your reserve.`,
      suggested_personal_decision: "SKIP",
    };
  }

  const light = cashflow.finance_health_status ?? "RED";
  const quality = asset?.deterministic_score ?? 65;
  const combined =
    light === "RED"
      ? Math.min(45, quality)
      : light === "YELLOW"
        ? Math.round(quality * 0.85)
        : Math.round(0.4 * 90 + 0.6 * quality);

  if (combined >= 76 && light === "GREEN") {
    return {
      review_verdict: "FAVORABLE",
      review_score: combined,
      review_rationale: isPt
        ? `Favorável para acompanhar ${asset?.ticker ?? "ativo"} (${combined}/100).`
        : `Supports monitoring ${asset?.ticker ?? "asset"} (${combined}/100).`,
      suggested_personal_decision: "FOLLOW_TRADE",
    };
  }
  if (combined >= 58) {
    return {
      review_verdict: "CAUTION",
      review_score: combined,
      review_rationale: isPt
        ? `Cautela (${combined}/100): confirme sobra mensal.`
        : `Caution (${combined}/100): verify monthly surplus.`,
      suggested_personal_decision: "WAIT_SURPLUS",
    };
  }
  return {
    review_verdict: "HOLD",
    review_score: combined,
    review_rationale: isPt
      ? `Aguardar (${combined}/100): fortaleça seu orçamento primeiro.`
      : `Wait (${combined}/100): strengthen your budget first.`,
    suggested_personal_decision: "SKIP",
  };
}
