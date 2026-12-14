import { round } from "./math";
import type { AssetClass, CashflowSummary, PortfolioHolding } from "./types";

export interface StressScenarioResult {
  key: string;
  label: string;
  asset_shock_pct: number;
  portfolio_loss_brl: number;
  trade_loss_brl: number;
  post_shock_net_worth_brl: number;
  emergency_reserve_intact: boolean;
}

export interface DcaComparison {
  lump_sum_amount_brl: number;
  dca_months: number;
  monthly_tranche_brl: number;
  cdi_yield_earned_while_waiting_brl: number;
  peak_cash_preserved_brl: number;
  recommended_mode: "LUMP_SUM" | "DCA_TRANCHES";
  rationale: string;
}

export interface StressTestResult {
  ticker: string;
  recommended_max_position_brl: number;
  proposed_exceeds_risk_cap: boolean;
  scenarios: StressScenarioResult[];
  dca_comparison: DcaComparison;
}

export function evaluateStressAndDca(params: {
  ticker: string;
  assetClass: AssetClass;
  proposedAmountBrl: number;
  assetVolatilityPct?: number;
  cashflow: CashflowSummary;
  holdings: PortfolioHolding[];
  cdiAnnualPct?: number;
  dcaMonths?: number;
}): StressTestResult {
  const cf = params.cashflow;
  const amount = Math.max(0, params.proposedAmountBrl);
  const cdi = params.cdiAnnualPct && params.cdiAnnualPct > 0 ? params.cdiAnnualPct : 10.5;
  const portfolioBefore = params.holdings.reduce(
    (sum, h) => sum + Math.max(0, h.quantity * h.current_price_brl),
    0
  );
  const freeCash =
    Math.max(0, cf.available_checking_cash_brl ?? 0) +
    Math.max(0, cf.monthly_investable_surplus_brl);
  const liquidReserve = Math.max(0, cf.liquid_emergency_reserve_brl);
  const netWorthBefore = portfolioBefore + freeCash + liquidReserve;

  const defaultVol =
    params.assetClass === "CRYPTO"
      ? 68
      : params.assetClass === "FII"
        ? 14
        : params.assetClass === "ETF"
          ? 20
          : 28;
  const vol = Math.max(
    8,
    params.assetVolatilityPct && params.assetVolatilityPct > 0 ? params.assetVolatilityPct : defaultVol
  );
  const volScaling = Math.min(1, 22 / vol);
  const budgetCap = cf.has_revolving_debt ? 0 : freeCash;
  const portfolioCap = (portfolioBefore + amount) * (0.2 * volScaling + 0.05);
  const recommendedMax = round(
    Math.max(0, Math.min(budgetCap, portfolioBefore > 0 ? portfolioCap : budgetCap * volScaling)),
    2
  );
  const exceedsCap = amount > recommendedMax;

  const isFxSensitive =
    params.assetClass === "BDR" ||
    params.assetClass === "US_STOCK" ||
    params.assetClass === "CRYPTO";
  const isRateSensitive = params.assetClass === "FII" || params.assetClass === "STOCK";
  const essentialTarget = Math.max(
    0,
    cf.monthly_essential_expenses_brl * cf.emergency_fund_target_months
  );

  const defs: Array<[string, string, number, number]> = [
    ["drawdown_20", "Queda forte do ativo (-20%)", -20, -10],
    ["crash_35", "Queda severa de mercado (-35%)", -35, -22],
    ["selic_plus_2", "Alta de juros (SELIC +2 p.p.)", isRateSensitive ? -12 : -5, -8],
    ["fx_minus_15", "Queda do dólar (-15%)", isFxSensitive ? -15 : -3, -4],
  ];

  const scenarios: StressScenarioResult[] = defs.map(([key, label, assetShock, broadShock]) => {
    const tradeLoss = round((amount * Math.abs(assetShock)) / 100, 2);
    const existingLoss = round((portfolioBefore * Math.abs(broadShock)) / 100, 2);
    const totalLoss = round(tradeLoss + existingLoss, 2);
    return {
      key,
      label,
      asset_shock_pct: assetShock,
      portfolio_loss_brl: totalLoss,
      trade_loss_brl: tradeLoss,
      post_shock_net_worth_brl: round(Math.max(0, netWorthBefore - totalLoss), 2),
      emergency_reserve_intact:
        liquidReserve >= essentialTarget &&
        (freeCash >= amount || cf.monthly_investable_surplus_brl > 0),
    };
  });

  const nMonths = Math.max(2, Math.min(12, Math.round(params.dcaMonths ?? 6)));
  const monthlyTranche = round(amount / nMonths, 2);
  const netCdiMonthly = (1 + (cdi * 0.825) / 100) ** (1 / 12) - 1;
  let cdiEarned = 0;
  let rem = amount;
  for (let i = 0; i < nMonths - 1; i += 1) {
    rem = Math.max(0, rem - monthlyTranche);
    cdiEarned += rem * netCdiMonthly;
  }
  cdiEarned = round(cdiEarned, 2);
  const peakPreserved = round(amount - monthlyTranche, 2);

  const preferDca =
    vol >= 30 ||
    amount > Math.max(1, cf.monthly_investable_surplus_brl * 2) ||
    exceedsCap;

  return {
    ticker: params.ticker.trim().toUpperCase(),
    recommended_max_position_brl: recommendedMax,
    proposed_exceeds_risk_cap: exceedsCap,
    scenarios,
    dca_comparison: {
      lump_sum_amount_brl: round(amount, 2),
      dca_months: nMonths,
      monthly_tranche_brl: monthlyTranche,
      cdi_yield_earned_while_waiting_brl: cdiEarned,
      peak_cash_preserved_brl: peakPreserved,
      recommended_mode: preferDca ? "DCA_TRANCHES" : "LUMP_SUM",
      rationale: preferDca
        ? `Dividir em ${nMonths} aportes de R$ ${monthlyTranche.toFixed(2)} reduz risco de timing (${vol.toFixed(1)}% vol) e rende est. R$ ${cdiEarned.toFixed(2)} no CDI.`
        : `Valor cabe com folga na sobra mensal e volatilidade controlada (${vol.toFixed(1)}%).`,
    },
  };
}
