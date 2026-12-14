import { describe, expect, test } from "bun:test";
import { EMPTY_MACRO_BENCHMARKS } from "../engines/catalog";
import {
  build12MonthPersonalRunway,
  computeCreditCardCycle,
  computeRecurringBurnSummary,
  computeUpcomingBills,
  detectRecurringCandidates,
  evaluateBudgetEnvelopes,
  projectSavingsGoal,
  rollUpAccounts,
} from "../engines/personalFinance";
import type {
  BudgetEnvelope,
  CashflowEntry,
  CashflowSummary,
  FinancialAccount,
  RecurringBill,
  SavingsGoal,
} from "../engines/types";

describe("personalFinance engine", () => {
  test("rollUpAccounts aggregates checking, reserve, brokerage and active card credit", () => {
    const accounts: FinancialAccount[] = [
      {
        id: "acc-1",
        name: "Nubank",
        account_type: "checking",
        institution: "Nu",
        balance_brl: 4500,
        credit_limit_brl: 0,
        is_liquid_reserve: false,
        has_revolving_debt: false,
        color_hex: "#06B6D4",
        icon_name: "wallet",
        updated_at: "2026-12-01T00:00:00Z",
      },
      {
        id: "acc-2",
        name: "Reserva CDI",
        account_type: "emergency_reserve",
        institution: "BTG",
        balance_brl: 18000,
        credit_limit_brl: 0,
        is_liquid_reserve: true,
        has_revolving_debt: false,
        color_hex: "#10B981",
        icon_name: "shield",
        updated_at: "2026-12-01T00:00:00Z",
      },
      {
        id: "acc-3",
        name: "Cartao Black",
        account_type: "credit_card",
        institution: "Itau",
        balance_brl: 1800,
        credit_limit_brl: 10000,
        closing_day: 20,
        due_day: 28,
        is_liquid_reserve: false,
        has_revolving_debt: false,
        color_hex: "#F59E0B",
        icon_name: "card",
        updated_at: "2026-12-01T00:00:00Z",
      },
    ];

    const rolled = rollUpAccounts(accounts);
    expect(rolled.availableCheckingCashBrl).toBe(4500);
    expect(rolled.liquidReserveBrl).toBe(18000);
    expect(rolled.creditCardLimitBrl).toBe(10000);
    expect(rolled.creditCardUsedBrl).toBe(1800);
    expect(rolled.hasRevolvingDebt).toBe(false);
  });

  test("computeCreditCardCycle determines best purchase day and utilization", () => {
    const card: FinancialAccount = {
      id: "c1",
      name: "Card",
      account_type: "credit_card",
      institution: "Nu",
      balance_brl: 2000,
      credit_limit_brl: 8000,
      closing_day: 20,
      due_day: 27,
      is_liquid_reserve: false,
      has_revolving_debt: false,
      color_hex: "#F59E0B",
      icon_name: "card",
      updated_at: "2026-12-01T00:00:00Z",
    };

    const cycle = computeCreditCardCycle(card, [], new Date(2026, 11, 6));
    expect(cycle.best_purchase_day).toBe(21);
    expect(cycle.utilization_pct).toBe(25);
    expect(cycle.available_brl).toBe(6000);
    expect(cycle.days_until_close).toBeGreaterThanOrEqual(0);
  });

  test("evaluateBudgetEnvelopes classifies ON_TRACK vs OVER_BUDGET", () => {
    const envelopes: BudgetEnvelope[] = [
      { id: "e1", category: "Alimentação", monthly_limit_brl: 1000, is_essential: true, color_hex: "#10B981" },
      { id: "e2", category: "Lazer", monthly_limit_brl: 400, is_essential: false, color_hex: "#06B6D4" },
    ];
    const entries: CashflowEntry[] = [
      {
        id: "t1",
        entry_type: "expense",
        category: "Alimentação",
        description: "Supermercado",
        amount_brl: 300,
        is_essential: true,
        competence_month: "2026-12",
        occurred_on: "2026-12-05",
        source_type: "manual",
        verification_status: "verified",
      },
      {
        id: "t2",
        entry_type: "expense",
        category: "Lazer",
        description: "Show",
        amount_brl: 450,
        is_essential: false,
        competence_month: "2026-12",
        occurred_on: "2026-12-05",
        source_type: "manual",
        verification_status: "verified",
      },
    ];

    const res = evaluateBudgetEnvelopes(envelopes, entries, "2026-12", new Date(2026, 11, 20));
    expect(res.find((r) => r.envelope.id === "e1")?.status).toBe("ON_TRACK");
    expect(res.find((r) => r.envelope.id === "e2")?.status).toBe("OVER_BUDGET");
  });

  test("detectRecurringCandidates identifies recurring charges across >=2 months", () => {
    const entries: CashflowEntry[] = [
      {
        id: "1",
        entry_type: "expense",
        category: "Assinaturas",
        description: "Internet Fibra",
        amount_brl: 119.9,
        is_essential: true,
        competence_month: "2026-11",
        occurred_on: "2026-11-10",
        source_type: "csv_ofx",
        verification_status: "verified",
      },
      {
        id: "2",
        entry_type: "expense",
        category: "Assinaturas",
        description: "Internet Fibra",
        amount_brl: 119.9,
        is_essential: true,
        competence_month: "2026-12",
        occurred_on: "2026-12-10",
        source_type: "csv_ofx",
        verification_status: "verified",
      },
    ];

    const cands = detectRecurringCandidates(entries, []);
    expect(cands.length).toBe(1);
    expect(cands[0].average_amount_brl).toBe(119.9);
    expect(cands[0].suggested_due_day).toBe(10);
  });

  test("computeUpcomingBills & computeRecurringBurnSummary handle weekly/monthly/yearly bills", () => {
    const bills: RecurringBill[] = [
      {
        id: "b1",
        title: "Aluguel",
        category: "Moradia",
        amount_brl: 2000,
        entry_type: "expense",
        cadence: "monthly",
        due_day: 10,
        is_essential: true,
        auto_remind_days: 3,
        last_paid_month: null,
        is_active: true,
        updated_at: "2026-12-01T00:00:00Z",
      },
    ];

    const burn = computeRecurringBurnSummary(bills);
    expect(burn.monthlyExpenseBurnBrl).toBe(2000);
    expect(burn.annualExpenseBurnBrl).toBe(24000);

    const upcoming = computeUpcomingBills(bills, new Date(2026, 11, 8), 30);
    expect(upcoming.length).toBe(1);
    expect(upcoming[0].is_due_soon).toBe(true);
    expect(upcoming[0].days_until_due).toBe(2);
  });

  test("projectSavingsGoal & build12MonthPersonalRunway compute deterministic curves", () => {
    const goal: SavingsGoal = {
      id: "g1",
      title: "Reserva",
      target_amount_brl: 10000,
      current_amount_brl: 4000,
      monthly_contribution_brl: 1000,
      yield_benchmark: "cdi",
      color_hex: "#10B981",
      icon_name: "flag",
      updated_at: "2026-12-01T00:00:00Z",
    };

    const proj = projectSavingsGoal(goal, { ...EMPTY_MACRO_BENCHMARKS, cdi_annual_pct: 12 }, new Date(2026, 11, 6));
    expect(proj.progress_pct).toBe(40);
    expect(proj.remaining_brl).toBe(6000);
    expect(proj.estimated_months_to_target).toBeLessThanOrEqual(6);

    const cashflow: CashflowSummary = {
      monthly_income_brl: 8000,
      monthly_essential_expenses_brl: 3500,
      monthly_lifestyle_expenses_brl: 1500,
      monthly_investable_surplus_brl: 3000,
      liquid_emergency_reserve_brl: 15000,
      emergency_fund_target_months: 6,
      has_revolving_debt: false,
      available_checking_cash_brl: 2000,
      credit_card_limit_brl: 8000,
      credit_card_used_brl: 1000,
      monthly_existing_installments_brl: 500,
      finance_health_status: "GREEN",
    };

    const runway = build12MonthPersonalRunway({ cashflow, entries: [], bills: [] });
    expect(runway.length).toBe(12);
    expect(runway[11].projected_free_cash_brl).toBeGreaterThan(runway[0].projected_free_cash_brl);
  });
});
