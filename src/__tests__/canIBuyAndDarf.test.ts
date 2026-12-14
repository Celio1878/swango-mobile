import { describe, expect, test } from "bun:test";
import { computePaymentMath, evaluateCanIBuy } from "../engines/canIBuy";
import { calculateMonthlyDarf } from "../engines/darf";
import type { CashflowSummary, TradeRecord } from "../engines/types";

describe("canIBuy & DARF 6015 engines", () => {
  test("computePaymentMath compares PIX cash discount vs interest-free CDI NPV installments", () => {
    const math = computePaymentMath({
      amountBrl: 3000,
      installmentsCount: 10,
      cashDiscountPct: 0,
      creditInterestMonthlyPct: 0,
      cdiAnnualPct: 12,
      canBuy: true,
      lang: "pt",
    });
    expect(math.installments_npv_cdi_brl).toBeLessThan(3000);
    expect(math.recommended_payment).toBe("CREDIT_INSTALLMENTS");

    const pixBetter = computePaymentMath({
      amountBrl: 3000,
      installmentsCount: 10,
      cashDiscountPct: 12,
      creditInterestMonthlyPct: 0,
      cdiAnnualPct: 12,
      canBuy: true,
      lang: "pt",
    });
    expect(pixBetter.recommended_payment).toBe("CASH_PIX");
  });

  test("evaluateCanIBuy flags RED when user has revolving debt or R$ 0 surplus", () => {
    const emptyCashflow: CashflowSummary = {
      monthly_income_brl: 0,
      monthly_essential_expenses_brl: 0,
      monthly_lifestyle_expenses_brl: 0,
      monthly_investable_surplus_brl: 0,
      liquid_emergency_reserve_brl: 0,
      emergency_fund_target_months: 6,
      has_revolving_debt: false,
      available_checking_cash_brl: 0,
      credit_card_limit_brl: 0,
      credit_card_used_brl: 0,
      monthly_existing_installments_brl: 0,
    };

    const res = evaluateCanIBuy({
      purchaseType: "consumer_good",
      itemName: "Monitor",
      proposedAmountBrl: 1500,
      cashflow: emptyCashflow,
      holdings: [],
      lang: "en",
    });
    expect(res.finance_traffic_light).toBe("RED");
    expect(["HOLD_BUDGET_CONSTRAINED", "AVOID_RISK_MISMATCH"]).toContain(res.verdict);
  });

  test("calculateMonthlyDarf applies R$ 20k swing stock exemption and taxes FIIs at 20%", () => {
    const trades: TradeRecord[] = [
      {
        id: "t1",
        ticker: "WEGE3",
        asset_class: "STOCK",
        side: "SELL",
        trade_mode: "swing",
        quantity: 200,
        unit_price_brl: 50,
        fees_brl: 0,
        executed_on: "2026-12-03",
        realized_pnl_brl: 1200,
        source_type: "manual",
      },
      {
        id: "t2",
        ticker: "MXRF11",
        asset_class: "FII",
        side: "SELL",
        trade_mode: "swing",
        quantity: 100,
        unit_price_brl: 10,
        fees_brl: 0,
        executed_on: "2026-12-04",
        realized_pnl_brl: 500,
        source_type: "manual",
      },
    ];

    const darf = calculateMonthlyDarf({
      competenceMonth: "2026-12",
      trades,
    });
    expect(darf.swing_stock_exempt_20k).toBe(true);
    expect(darf.tax_due_swing_brl).toBe(0);
    expect(darf.tax_due_fii_brl).toBe(100);
    expect(darf.total_darf_due_brl).toBeLessThan(100); // minor IRRF withheld deduction
  });
});
