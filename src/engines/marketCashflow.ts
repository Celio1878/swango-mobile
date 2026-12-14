import { EMPTY_MACRO_BENCHMARKS, classifyTickerAssetClass } from "./catalog";
import { clamp, round } from "./math";
import type {
  AssetClass,
  AssetCompareResult,
  B3AssetSnapshot,
  CashflowEntry,
  CashflowSummary,
  FinanceTrafficLight,
  MacroBenchmarks,
  NormalizedAssetSeries,
  PortfolioHolding,
  TradeRecord,
} from "./types";

export function classifyB3Ticker(ticker: string): AssetClass {
  return classifyTickerAssetClass(ticker);
}

export function compareAssets(
  tickers: string[],
  catalog: B3AssetSnapshot[] = [],
  macro: MacroBenchmarks = EMPTY_MACRO_BENCHMARKS
): AssetCompareResult {
  const uniqueTickers = Array.from(
    new Set(tickers.map((t) => t.trim().toUpperCase()).filter(Boolean))
  ).slice(0, 6);

  const selected = uniqueTickers
    .map((t) => catalog.find((item) => item.ticker === t))
    .filter((item): item is B3AssetSnapshot => Boolean(item));

  const assets = selected.length > 0 ? selected : catalog.slice(0, 6);
  if (assets.length === 0) {
    return {
      assets: [],
      series: [],
      macro,
      best_quality_ticker: "",
      best_income_ticker: "",
      best_valuation_ticker: "",
    };
  }

  const series: NormalizedAssetSeries[] = assets.map((asset) => {
    const history = asset.price_history_12m.length
      ? asset.price_history_12m
      : [{ date: new Date().toISOString().slice(0, 7), price: asset.close_price_brl }];
    const base = history[0]?.price || asset.close_price_brl || 1;
    const normalized_100 = history.map((pt) => ({
      date: pt.date,
      price: round((pt.price / base) * 100, 2),
    }));

    const returns: number[] = [];
    let peak = history[0]?.price || 1;
    let maxDrawdown = 0;
    for (let i = 0; i < history.length; i += 1) {
      const price = history[i].price;
      if (price > peak) peak = price;
      const dd = peak > 0 ? ((price - peak) / peak) * 100 : 0;
      if (dd < maxDrawdown) maxDrawdown = dd;
      if (i > 0 && history[i - 1].price > 0) {
        returns.push((price - history[i - 1].price) / history[i - 1].price);
      }
    }

    const mean = returns.length ? returns.reduce((a, b) => a + b, 0) / returns.length : 0;
    const variance = returns.length
      ? returns.reduce((acc, r) => acc + (r - mean) ** 2, 0) / returns.length
      : 0;
    const annualizedVol = Math.sqrt(variance) * Math.sqrt(12) * 100;

    const m = asset.multiples;
    const valuation = clamp(
      m.p_vp !== undefined
        ? m.p_vp <= 1
          ? 92
          : m.p_vp <= 2
            ? 78
            : Math.max(30, 88 - m.p_vp * 5)
        : m.p_l !== undefined && m.p_l > 0
          ? Math.max(25, 100 - m.p_l * 2)
          : 55
    );
    const profitability = clamp(m.roe_pct !== undefined ? m.roe_pct * 3 : 60);
    const income = clamp(m.dy_12m_pct * 7.2);
    const solvency = clamp(
      m.net_debt_to_ebitda !== undefined
        ? m.net_debt_to_ebitda <= 0
          ? 96
          : 92 - m.net_debt_to_ebitda * 16
        : m.vacancy_rate_pct !== undefined
          ? 95 - m.vacancy_rate_pct * 3
          : 75
    );
    const growth = clamp(
      m.yoy_revenue_growth_pct !== undefined
        ? 55 + m.yoy_revenue_growth_pct * 2.2
        : 55 + asset.price_change_12m_pct * 0.9
    );

    return {
      ticker: asset.ticker,
      asset_class: asset.asset_class,
      normalized_100,
      total_return_12m_pct: round(asset.price_change_12m_pct, 2),
      annualized_volatility_pct: round(annualizedVol, 2),
      max_drawdown_pct: round(Math.abs(maxDrawdown), 2),
      radar_scores: {
        valuation: Math.round(valuation),
        profitability: Math.round(profitability),
        income: Math.round(income),
        solvency: Math.round(solvency),
        growth: Math.round(growth),
      },
    };
  });

  const bestQuality = [...assets].sort((a, b) => b.deterministic_score - a.deterministic_score)[0]?.ticker ?? assets[0].ticker;
  const bestIncome = [...assets].sort((a, b) => b.multiples.dy_12m_pct - a.multiples.dy_12m_pct)[0]?.ticker ?? assets[0].ticker;
  const bestValuation = [...series].sort((a, b) => b.radar_scores.valuation - a.radar_scores.valuation)[0]?.ticker ?? assets[0].ticker;

  return {
    assets,
    series,
    macro,
    best_quality_ticker: bestQuality,
    best_income_ticker: bestIncome,
    best_valuation_ticker: bestValuation,
  };
}

export function summarizeCashflow(
  entries: CashflowEntry[],
  liquidEmergencyReserveBrl: number,
  emergencyFundTargetMonths = 6,
  hasRevolvingDebt = false,
  competenceMonth?: string,
  extraParams?: {
    availableCheckingCashBrl?: number;
    creditCardLimitBrl?: number;
    creditCardUsedBrl?: number;
    monthlyExistingInstallmentsBrl?: number;
  }
): CashflowSummary {
  const scoped = competenceMonth
    ? entries.filter((e) => e.competence_month === competenceMonth)
    : entries;
  const active = scoped.length > 0 ? scoped : entries;

  const monthlyIncome = active
    .filter((e) => e.entry_type === "income")
    .reduce((sum, e) => sum + e.amount_brl, 0);
  const essentialExpenses = active
    .filter((e) => e.entry_type === "expense" && e.is_essential)
    .reduce((sum, e) => sum + e.amount_brl, 0);
  const lifestyleExpenses = active
    .filter((e) => e.entry_type === "expense" && !e.is_essential)
    .reduce((sum, e) => sum + e.amount_brl, 0);

  const availableCheckingCashBrl = round(extraParams?.availableCheckingCashBrl ?? 0, 2);
  const creditCardLimitBrl = round(extraParams?.creditCardLimitBrl ?? 0, 2);
  const creditCardUsedBrl = round(extraParams?.creditCardUsedBrl ?? 0, 2);
  const monthlyExistingInstallmentsBrl = round(extraParams?.monthlyExistingInstallmentsBrl ?? 0, 2);

  const surplus = round(
    monthlyIncome - essentialExpenses - lifestyleExpenses - monthlyExistingInstallmentsBrl,
    2
  );
  const committed = essentialExpenses + lifestyleExpenses + monthlyExistingInstallmentsBrl;
  const dtiPct = monthlyIncome > 0 ? (committed / monthlyIncome) * 100 : committed > 0 ? 100 : 0;
  const creditUtilPct =
    creditCardLimitBrl > 0 ? (creditCardUsedBrl / creditCardLimitBrl) * 100 : 0;
  const reserveMonths =
    essentialExpenses > 0 ? liquidEmergencyReserveBrl / essentialExpenses : 0;

  let financeHealthStatus: FinanceTrafficLight = "GREEN";
  if (
    hasRevolvingDebt ||
    (monthlyIncome === 0 && liquidEmergencyReserveBrl === 0 && availableCheckingCashBrl === 0) ||
    (essentialExpenses > 0 && reserveMonths < emergencyFundTargetMonths * 0.5) ||
    dtiPct > 85 ||
    creditUtilPct > 75
  ) {
    financeHealthStatus = "RED";
  } else if (
    (essentialExpenses > 0 && reserveMonths < emergencyFundTargetMonths) ||
    dtiPct > 70 ||
    creditUtilPct > 50 ||
    surplus <= 0
  ) {
    financeHealthStatus = "YELLOW";
  }

  return {
    monthly_income_brl: round(monthlyIncome, 2),
    monthly_essential_expenses_brl: round(essentialExpenses, 2),
    monthly_lifestyle_expenses_brl: round(lifestyleExpenses, 2),
    monthly_investable_surplus_brl: surplus,
    liquid_emergency_reserve_brl: round(liquidEmergencyReserveBrl, 2),
    emergency_fund_target_months: emergencyFundTargetMonths,
    has_revolving_debt: hasRevolvingDebt,
    available_checking_cash_brl: availableCheckingCashBrl,
    credit_card_limit_brl: creditCardLimitBrl,
    credit_card_used_brl: creditCardUsedBrl,
    monthly_existing_installments_brl: monthlyExistingInstallmentsBrl,
    finance_health_status: financeHealthStatus,
  };
}

export function deriveHoldingsFromTrades(
  trades: TradeRecord[],
  marketPrices: Record<string, number> = {}
): { holdings: PortfolioHolding[]; enrichedTrades: TradeRecord[] } {
  const indexed = trades.map((t, idx) => ({ t, idx }));
  indexed.sort((a, b) => {
    const cmp = a.t.executed_on.localeCompare(b.t.executed_on);
    if (cmp !== 0) return cmp;
    if (a.t.side === "BUY" && b.t.side === "SELL") return -1;
    if (a.t.side === "SELL" && b.t.side === "BUY") return 1;
    return a.idx - b.idx;
  });

  const positions = new Map<
    string,
    {
      ticker: string;
      asset_class: AssetClass;
      quantity: number;
      totalCost: number;
      avgCost: number;
      lastPrice: number;
      sourceType: TradeRecord["source_type"];
    }
  >();

  const enrichedMap = new Map<number, TradeRecord>();

  for (const { t, idx } of indexed) {
    const ticker = t.ticker.trim().toUpperCase();
    const pos = positions.get(ticker) ?? {
      ticker,
      asset_class: t.asset_class || classifyB3Ticker(ticker),
      quantity: 0,
      totalCost: 0,
      avgCost: 0,
      lastPrice: 0,
      sourceType: t.source_type,
    };

    let updatedTrade = t;
    if (t.side === "BUY") {
      const cost = t.quantity * t.unit_price_brl + (t.fees_brl || 0);
      pos.quantity = round(pos.quantity + t.quantity, 4);
      pos.totalCost = round(pos.totalCost + cost, 4);
      pos.avgCost = pos.quantity > 0 ? round(pos.totalCost / pos.quantity, 4) : 0;
      if (t.unit_price_brl > 0) pos.lastPrice = t.unit_price_brl;
      pos.sourceType = t.source_type;
    } else if (t.side === "SELL") {
      const computedPnl =
        t.realized_pnl_brl !== undefined
          ? t.realized_pnl_brl
          : pos.avgCost > 0
            ? round(t.quantity * t.unit_price_brl - (t.fees_brl || 0) - t.quantity * pos.avgCost, 2)
            : 0;
      updatedTrade = { ...t, realized_pnl_brl: computedPnl };
      pos.quantity = round(Math.max(0, pos.quantity - t.quantity), 4);
      pos.totalCost = round(pos.quantity * pos.avgCost, 4);
      if (t.unit_price_brl > 0) pos.lastPrice = t.unit_price_brl;
    }

    positions.set(ticker, pos);
    enrichedMap.set(idx, updatedTrade);
  }

  const enrichedTrades = trades.map((_, idx) => enrichedMap.get(idx) ?? trades[idx]);

  const holdings: PortfolioHolding[] = [];
  for (const pos of positions.values()) {
    if (pos.quantity <= 0.0001) continue;
    const currentPrice = marketPrices[pos.ticker] ?? (pos.lastPrice > 0 ? pos.lastPrice : pos.avgCost);
    holdings.push({
      ticker: pos.ticker,
      asset_class: pos.asset_class,
      sector: "Carteira Importada",
      quantity: pos.quantity,
      avg_cost_brl: round(pos.avgCost, 2),
      current_price_brl: round(currentPrice, 2),
      source_type: pos.sourceType,
    });
  }

  return { holdings, enrichedTrades };
}
