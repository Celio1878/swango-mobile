import { describe, expect, test } from "bun:test";
import {
  buildCashflowSankey,
  buildSpendingHeatmap,
  computeFinancialHealthAndNetWorth,
  computeVarianceWaterfallAndAnomalies,
  detectMoneyLeaksAndPlaybook,
  runMonteCarloRunway,
} from "../engines/dataScience";
import type { CashflowEntry, CashflowSummary } from "../engines/types";

describe("dataScience 0 MB statistical/ML engine", () => {
  const cf: CashflowSummary = {
    monthly_income_brl: 8000,
    monthly_essential_expenses_brl: 3200,
    monthly_lifestyle_expenses_brl: 1200,
    monthly_investable_surplus_brl: 3200,
    liquid_emergency_reserve_brl: 16000,
    emergency_fund_target_months: 6,
    has_revolving_debt: false,
    available_checking_cash_brl: 4000,
    credit_card_limit_brl: 10000,
    credit_card_used_brl: 7500,
    monthly_existing_installments_brl: 400,
  };

  const todayIso = new Date().toISOString().slice(0, 10);
  const currMonth = todayIso.slice(0, 7);

  const entries: CashflowEntry[] = [
    {
      id: "e1",
      entry_type: "expense",
      category: "Alimentação",
      description: "Mercado",
      amount_brl: 120,
      is_essential: true,
      competence_month: currMonth,
      occurred_on: todayIso,
      source_type: "manual",
      verification_status: "verified",
    },
    {
      id: "e2",
      entry_type: "expense",
      category: "Alimentação",
      description: "Padaria",
      amount_brl: 110,
      is_essential: true,
      competence_month: currMonth,
      occurred_on: todayIso,
      source_type: "manual",
      verification_status: "verified",
    },
    {
      id: "e3",
      entry_type: "expense",
      category: "Alimentação",
      description: "Hortifruti",
      amount_brl: 105,
      is_essential: true,
      competence_month: currMonth,
      occurred_on: todayIso,
      source_type: "manual",
      verification_status: "verified",
    },
    {
      id: "e4",
      entry_type: "expense",
      category: "Alimentação",
      description: "Evento Especial Supermercado",
      amount_brl: 950,
      is_essential: true,
      competence_month: currMonth,
      occurred_on: todayIso,
      source_type: "manual",
      verification_status: "verified",
    },
    {
      id: "e5",
      entry_type: "expense",
      category: "Assinaturas",
      description: "Streaming Plus",
      amount_brl: 50,
      is_essential: false,
      competence_month: "2026-01",
      occurred_on: "2026-01-10",
      source_type: "manual",
      verification_status: "verified",
    },
    {
      id: "e6",
      entry_type: "expense",
      category: "Assinaturas",
      description: "Streaming Plus",
      amount_brl: 70,
      is_essential: false,
      competence_month: currMonth,
      occurred_on: todayIso,
      source_type: "manual",
      verification_status: "verified",
    },
  ];

  test("buildCashflowSankey distributes total inflow cleanly across categories, installments, and surplus", () => {
    const sankey = buildCashflowSankey(entries, cf, []);
    expect(sankey.totalInflowBrl).toBe(8000);
    expect(sankey.links.length).toBeGreaterThanOrEqual(3);
    expect(sankey.links.some((l) => l.targetId === "surplus")).toBe(true);
  });

  test("buildSpendingHeatmap builds 35 daily cells and detects today total", () => {
    const hm = buildSpendingHeatmap(entries);
    expect(hm.cells.length).toBe(35);
    expect(hm.total35dBrl).toBeGreaterThanOrEqual(1285);
    expect(hm.zeroSpendDays).toBeLessThanOrEqual(35);
  });

  test("runMonteCarloRunway is deterministic with seeded PRNG and orders P10 <= P50 <= P90", () => {
    const r1 = runMonteCarloRunway({ cashflow: cf, goals: [], pathsCount: 300, seed: 42 });
    const r2 = runMonteCarloRunway({ cashflow: cf, goals: [], pathsCount: 300, seed: 42 });
    expect(r1.months.length).toBe(12);
    expect(r1.p50EndingCashBrl).toBe(r2.p50EndingCashBrl);
    for (const m of r1.months) {
      expect(m.p10Brl).toBeLessThanOrEqual(m.p50Brl);
      expect(m.p50Brl).toBeLessThanOrEqual(m.p90Brl);
    }

    const boosted = runMonteCarloRunway({
      cashflow: cf,
      goals: [],
      monthlySavingsBoostBrl: 1500,
      pathsCount: 300,
      seed: 42,
    });
    expect(boosted.p50EndingCashBrl).toBeGreaterThan(r1.p50EndingCashBrl);
  });

  test("computeVarianceWaterfallAndAnomalies flags MAD outlier and detects leaks", () => {
    const variance = computeVarianceWaterfallAndAnomalies(entries, currMonth);
    expect(variance.anomalies.some((a) => a.entryId === "e4")).toBe(true);

    const leaks = detectMoneyLeaksAndPlaybook({
      entries,
      bills: [],
      cashflow: cf,
      envelopes: [],
    });
    expect(leaks.topLeaks.some((l) => l.kind === "subscription_creep")).toBe(true);
    expect(leaks.topLeaks.some((l) => l.kind === "card_pressure")).toBe(true);
    expect(leaks.weeklyBriefingPt.length).toBeGreaterThan(10);

    const health = computeFinancialHealthAndNetWorth({
      cashflow: cf,
      accounts: [],
      entries,
      holdings: [],
      budgetEnvelopes: [],
    });
    expect(health.overallScore).toBeGreaterThan(0);
    expect(health.overallScore).toBeLessThanOrEqual(100);
    expect(health.netWorthSeries.length).toBe(6);
  });
});
