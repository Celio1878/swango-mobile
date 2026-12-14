import { describe, expect, test } from "bun:test";
import {
  ACADEMY_TRACKS,
  SECURITY_AUDIT_CHECKLIST,
  computeCompoundInvestmentProjection,
  computeSalaryAllocationPlan,
  computeSecurityAuditScore,
  evaluateDarfLearningScenario,
} from "../engines/academy";
import { computeDecisionAlpha } from "../engines/decisionAlpha";
import { getSwanGoTierLimits } from "../engines/freemium";
import { evaluatePreTradeRisk } from "../engines/quantRisk";
import { evaluateStressAndDca } from "../engines/stressTest";
import { simulatePreTradeTax } from "../engines/taxSimulator";
import type { B3AssetSnapshot, CashflowSummary, DecisionEntry, PortfolioHolding } from "../engines/types";

describe("quantRisk, taxSimulator, stressTest, decisionAlpha & academy", () => {
  const holdings: PortfolioHolding[] = [
    {
      ticker: "WEGE3",
      asset_class: "STOCK",
      sector: "Bens Industriais",
      quantity: 100,
      avg_cost_brl: 45,
      current_price_brl: 52,
    },
  ];

  const catalog: B3AssetSnapshot[] = [
    {
      ticker: "WEGE3",
      company_name: "WEG SA",
      sector: "Bens Industriais",
      subsector: "Motores",
      asset_class: "STOCK",
      close_price_brl: 52,
      price_change_1d_pct: 1,
      price_change_12m_pct: 22,
      price_history_12m: [
        { date: "2026-06", price: 42 },
        { date: "2026-08", price: 46 },
        { date: "2026-10", price: 49 },
        { date: "2026-12", price: 52 },
      ],
      fundamentals_4q: [],
      multiples: { p_l: 28, roe_pct: 32, dy_12m_pct: 1.8 },
      deterministic_score: 82,
      last_cvm_filing_version: "3T26",
      data_source: "dbt_gold_cache",
    },
  ];

  test("pre-trade risk, tax, stress & decision alpha compute deterministically", () => {
    const fiiAsset: B3AssetSnapshot = {
      ticker: "HGLG11",
      company_name: "CSHG Logistica",
      sector: "Fundos Imobiliarios",
      subsector: "Logistica",
      asset_class: "FII",
      close_price_brl: 160,
      price_change_1d_pct: 0,
      price_change_12m_pct: 8,
      price_history_12m: [
        { date: "2026-06", price: 152 },
        { date: "2026-08", price: 155 },
        { date: "2026-10", price: 158 },
        { date: "2026-12", price: 160 },
      ],
      fundamentals_4q: [],
      multiples: { p_vp: 0.98, dy_12m_pct: 9.2 },
      deterministic_score: 80,
      last_cvm_filing_version: "2026-11",
      data_source: "dbt_gold_cache",
    };

    const risk = evaluatePreTradeRisk({
      proposedAsset: fiiAsset,
      proposedAmountBrl: 3000,
      holdings,
      catalog: [...catalog, fiiAsset],
      cdiAnnualPct: 11.15,
    });
    expect(risk.post_sector_weight_pct).toBeLessThan(100);
    expect(risk.post_volatility_pct).toBeGreaterThan(0);

    const tax = simulatePreTradeTax({
      ticker: "WEGE3",
      assetClass: "STOCK",
      side: "SELL",
      quantity: 100,
      proposedPriceBrl: 52,
      avgCostBrl: 45,
      competenceMonth: "2026-12",
      existingMonthTrades: [],
    });
    expect(tax.breaches_exemption_limit).toBe(false);
    expect(tax.estimated_tax_brl).toBe(0);

    const cf: CashflowSummary = {
      monthly_income_brl: 10000,
      monthly_essential_expenses_brl: 4000,
      monthly_lifestyle_expenses_brl: 1500,
      monthly_investable_surplus_brl: 4500,
      liquid_emergency_reserve_brl: 30000,
      emergency_fund_target_months: 6,
      has_revolving_debt: false,
      available_checking_cash_brl: 5000,
    };

    const stress = evaluateStressAndDca({
      ticker: "WEGE3",
      assetClass: "STOCK",
      proposedAmountBrl: 3000,
      cashflow: cf,
      holdings,
      cdiAnnualPct: 11.15,
    });
    expect(stress.scenarios.length).toBe(4);
    expect(stress.recommended_max_position_brl).toBeGreaterThan(0);

    const decs: DecisionEntry[] = [
      {
        id: "d1",
        title: "Buy WEGE3",
        category: "trade_possibility",
        ticker: "WEGE3",
        amount_brl: 2000,
        reference_price_brl: 45,
        finance_traffic_light: "GREEN",
        review_verdict: "FAVORABLE",
        review_score: 84,
        review_rationale: "Good",
        personal_decision: "FOLLOW_TRADE",
        personal_notes: "",
        aligned_with_review: true,
        payload_sha256: "abc",
        created_at: "2026-09-01T00:00:00Z",
      },
    ];
    const alpha = computeDecisionAlpha({ decisions: decs, currentPrices: { WEGE3: 52 } });
    expect(alpha.owner_hit_rate_pct).toBe(100);
    expect(alpha.cumulative_alpha_brl).toBeGreaterThan(0);
  });

  test("academy tracks, security audit, compound projections & tier limits work", () => {
    expect(ACADEMY_TRACKS.length).toBe(4);
    const salaryPlan = computeSalaryAllocationPlan({
      netSalaryBrl: 10000,
      fixedBillsBrl: 4500,
      variableLifestyleBrl: 2500,
      rulePreset: "50-30-20",
    });
    expect(salaryPlan.status).toBe("GREEN");
    expect(salaryPlan.payYourselfFirstTransferBrl).toBe(2000);

    const compound = computeCompoundInvestmentProjection({
      initialAmountBrl: 10000,
      monthlyContributionBrl: 1000,
      years: 10,
      nominalAnnualReturnPct: 12,
      inflationAnnualPct: 4.5,
    });
    expect(compound.nominalFinalBalanceBrl).toBeGreaterThan(compound.realFinalBalanceBrl);

    const sec = computeSecurityAuditScore(
      SECURITY_AUDIT_CHECKLIST.slice(0, Math.ceil(SECURITY_AUDIT_CHECKLIST.length * 0.85)).map((item) => item.id)
    );
    expect(sec.readinessLevel).toBe("fortified");

    const darfEx = evaluateDarfLearningScenario({
      assetClass: "STOCK",
      tradeMode: "swing",
      monthlyGrossSalesBrl: 15000,
      grossProfitBrl: 2000,
      accumulatedPriorLossBrl: 0,
    });
    expect(darfEx.isExempt20k).toBe(true);

    expect(getSwanGoTierLimits("free").maxWorkspaces).toBeGreaterThanOrEqual(50);
    expect(getSwanGoTierLimits("pro").maxWorkspaces).toBeGreaterThanOrEqual(50);
  });
});
