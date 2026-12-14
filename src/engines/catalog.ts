import type {
  AssetClass,
  AssetMultiples,
  B3AssetSnapshot,
  MacroBenchmarks,
  PortfolioHolding,
  PricePoint,
} from "./types";

export const EMPTY_MACRO_BENCHMARKS: MacroBenchmarks = {
  selic_annual_pct: 0,
  cdi_annual_pct: 0,
  ipca_12m_pct: 0,
  ptax_usd_brl: 0,
  tesouro_ipca_2035_real_pct: 0,
  ibov_12m_change_pct: 0,
  source: "unavailable",
};

export const KNOWN_B3_ETFS = new Set([
  "BOVA11",
  "SMAL11",
  "IVVB11",
  "HASH11",
  "NASD11",
  "SPXI11",
  "DIVO11",
  "IDIV11",
  "ECOO11",
  "FIND11",
  "MATB11",
  "IMAB11",
  "B5P211",
  "IRFM11",
  "LFTS11",
  "GOLD11",
  "XFIX11",
  "TECK11",
  "WRLD11",
  "BOVV11",
]);

export const KNOWN_CRYPTO_SYMBOLS = new Set([
  "BTC",
  "ETH",
  "SOL",
  "BNB",
  "XRP",
  "ADA",
  "AVAX",
  "LINK",
  "DOT",
  "DOGE",
  "LTC",
  "UNI",
  "ATOM",
  "NEAR",
  "APT",
  "ARB",
  "OP",
  "SUI",
  "MATIC",
  "AAVE",
  "MKR",
  "RENDER",
  "INJ",
  "FIL",
  "XLM",
  "HBAR",
  "ETC",
  "BCH",
  "USDC",
  "USDT",
]);

export function classifyTickerAssetClass(ticker: string): AssetClass {
  const t = ticker.trim().toUpperCase().replace(/\.SA$/, "");
  if (KNOWN_CRYPTO_SYMBOLS.has(t) || t.endsWith("-USD") || t.endsWith("USDT")) return "CRYPTO";
  if (/3[12345]$/.test(t) || /39$/.test(t)) return "BDR";
  if (/11$/.test(t)) {
    return KNOWN_B3_ETFS.has(t) ? "ETF" : "FII";
  }
  if (/^[A-Z]{4}[3456]$/.test(t)) return "STOCK";
  if (/^[A-Z]{1,5}$/.test(t)) return "US_STOCK";
  return "STOCK";
}

export function computeDeterministicAssetScore(
  multiples: AssetMultiples,
  assetClass: AssetClass,
  priceChange12mPct: number
): number {
  let score = 62;
  if (multiples.dy_12m_pct >= 6) score += 10;
  else if (multiples.dy_12m_pct >= 3) score += 5;

  if (assetClass === "FII") {
    if (multiples.p_vp !== undefined) {
      if (multiples.p_vp <= 0.95) score += 12;
      else if (multiples.p_vp <= 1.05) score += 6;
      else score -= 6;
    }
    if (multiples.vacancy_rate_pct !== undefined) {
      if (multiples.vacancy_rate_pct <= 5) score += 6;
      else if (multiples.vacancy_rate_pct > 12) score -= 10;
    }
  } else if (assetClass === "CRYPTO") {
    if (priceChange12mPct > 25) score += 6;
    else if (priceChange12mPct < -30) score -= 10;
  } else {
    if (multiples.p_l !== undefined && multiples.p_l > 0) {
      if (multiples.p_l <= 10) score += 10;
      else if (multiples.p_l <= 18) score += 5;
      else if (multiples.p_l > 35) score -= 8;
    }
    if (multiples.roe_pct !== undefined) {
      if (multiples.roe_pct >= 18) score += 10;
      else if (multiples.roe_pct >= 12) score += 4;
      else if (multiples.roe_pct < 6) score -= 8;
    }
    if (multiples.net_debt_to_ebitda !== undefined) {
      if (multiples.net_debt_to_ebitda <= 0) score += 8;
      else if (multiples.net_debt_to_ebitda <= 1.5) score += 4;
      else if (multiples.net_debt_to_ebitda > 3) score -= 12;
    }
  }

  if (priceChange12mPct > 10) score += 4;
  else if (priceChange12mPct < -15) score -= 6;

  return Math.max(15, Math.min(98, Math.round(score)));
}

export function buildAssetSnapshotFromHolding(
  holding: PortfolioHolding,
  history?: PricePoint[],
  multiplesOverride?: Partial<AssetMultiples>
): B3AssetSnapshot {
  const ticker = holding.ticker.trim().toUpperCase();
  const assetClass = holding.asset_class || classifyTickerAssetClass(ticker);
  const price = holding.current_price_brl > 0 ? holding.current_price_brl : holding.avg_cost_brl;
  const pts =
    history && history.length > 0
      ? history
      : [{ date: new Date().toISOString().slice(0, 7), price }];
  const firstPrice = pts[0]?.price || price || 1;
  const change12m =
    pts.length > 1 && firstPrice > 0
      ? Math.round(((price - firstPrice) / firstPrice) * 1000) / 10
      : holding.avg_cost_brl > 0
        ? Math.round(((price - holding.avg_cost_brl) / holding.avg_cost_brl) * 1000) / 10
        : 0;

  const multiples: AssetMultiples = {
    dy_12m_pct: multiplesOverride?.dy_12m_pct ?? 0,
    ...multiplesOverride,
  };

  return {
    ticker,
    company_name: ticker,
    sector: holding.sector || "Portfolio",
    subsector: assetClass,
    asset_class: assetClass,
    close_price_brl: price,
    price_change_1d_pct: 0,
    price_change_12m_pct: change12m,
    price_history_12m: pts,
    fundamentals_4q: [],
    multiples,
    provenance: {
      data_source: "user_uploaded",
      last_filing_version: "USER-UPLOADED",
      transform_engine: "client_deterministic",
      sla_status: "USER_UPLOADED",
    },
    deterministic_score: computeDeterministicAssetScore(multiples, assetClass, change12m),
    last_cvm_filing_version: "USER-UPLOADED",
    data_source: "user_uploaded",
  };
}
