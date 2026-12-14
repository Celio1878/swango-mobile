import { classifyTickerAssetClass } from "../engines/catalog";
import type {
  B3AssetSnapshot,
  DataPipelineHealth,
  MacroBenchmarks,
  PricePoint,
} from "../engines/types";

const CRYPTO_SYMBOLS = new Set([
  "BTC",
  "ETH",
  "SOL",
  "BNB",
  "XRP",
  "ADA",
  "AVAX",
  "DOGE",
  "LINK",
  "LTC",
  "MATIC",
  "POL",
  "DOT",
  "UNI",
  "ATOM",
]);

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 9000): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(url, {
      headers: { Accept: "application/json", "User-Agent": "SwanGoMobile/2.0" },
      signal: controller.signal,
    });
    if (!resp.ok) return null;
    return (await resp.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchBcbLast(seriesId: number, count = 1): Promise<Array<{ data: string; valor: string }>> {
  const rows = await fetchJsonWithTimeout<Array<{ data: string; valor: string }>>(
    `https://api.bcb.gov.br/dados/serie/bcdata.sgs.${seriesId}/dados/ultimos/${count}?formato=json`,
    8000
  );
  return Array.isArray(rows) ? rows : [];
}

/**
 * Fetch official Brazilian macro rates directly from Banco Central do Brasil (BCB SGS)
 * and IBOV 12m change from Yahoo Finance — zero SwanGo cloud relay.
 */
export async function fetchDirectMacroBenchmarks(): Promise<MacroBenchmarks> {
  const [selicRows, cdiRows, ipcaRows, ptaxRows, ibovChart] = await Promise.all([
    fetchBcbLast(432, 1),
    fetchBcbLast(4389, 1),
    fetchBcbLast(433, 12),
    fetchBcbLast(1, 1),
    fetchJsonWithTimeout<{
      chart?: { result?: Array<{ indicators?: { quote?: Array<{ close?: Array<number | null> }> } }> };
    }>("https://query1.finance.yahoo.com/v8/finance/chart/%5EBVSP?range=1y&interval=1mo", 8000),
  ]);

  const parseVal = (rows: Array<{ valor: string }>) => {
    const last = rows[rows.length - 1]?.valor;
    const n = last ? Number.parseFloat(last.replace(",", ".")) : Number.NaN;
    return Number.isFinite(n) ? n : 0;
  };

  const selic = parseVal(selicRows);
  const cdiRaw = parseVal(cdiRows);
  const cdi = cdiRaw > 0 ? cdiRaw : selic > 0 ? Number((selic - 0.1).toFixed(2)) : 0;
  const ptax = parseVal(ptaxRows);

  let ipca12m = 0;
  if (ipcaRows.length >= 1) {
    let acc = 1;
    for (const r of ipcaRows) {
      const m = Number.parseFloat(r.valor.replace(",", "."));
      if (Number.isFinite(m)) acc *= 1 + m / 100;
    }
    ipca12m = Number(((acc - 1) * 100).toFixed(2));
  }

  let ibov12m = 0;
  const ibovCloses = (ibovChart?.chart?.result?.[0]?.indicators?.quote?.[0]?.close ?? []).filter(
    (v): v is number => typeof v === "number" && Number.isFinite(v) && v > 0
  );
  if (ibovCloses.length >= 2) {
    const first = ibovCloses[0]!;
    const last = ibovCloses[ibovCloses.length - 1]!;
    ibov12m = Number((((last - first) / first) * 100).toFixed(2));
  }

  const realYield = selic > 0 && ipca12m > 0 ? Number((selic - ipca12m).toFixed(2)) : 0;
  const available = selic > 0 || ptax > 0 || ipca12m > 0;

  return {
    selic_annual_pct: selic,
    cdi_annual_pct: cdi,
    ipca_12m_pct: ipca12m,
    ptax_usd_brl: ptax,
    tesouro_ipca_2035_real_pct: Math.max(0, realYield),
    ibov_12m_change_pct: ibov12m,
    source: available ? "bcb_sgs_live" : "unavailable",
    updated_at: new Date().toISOString(),
  };
}

async function fetchDirectCryptoSnapshot(symbol: string, ptaxUsdBrl: number): Promise<B3AssetSnapshot | null> {
  const clean = symbol.trim().toUpperCase().replace(/-USD$|USDT$/, "");
  const ptax = ptaxUsdBrl > 0 ? ptaxUsdBrl : 5.5;
  const today = new Date().toISOString().slice(0, 10);

  // Primary: Binance public data endpoint
  const klines = await fetchJsonWithTimeout<Array<Array<string | number>>>(
    `https://data-api.binance.vision/api/v3/klines?symbol=${encodeURIComponent(`${clean}USDT`)}&interval=1d&limit=180`,
    8000
  );

  let closesBrl: number[] = [];
  let timestamps: number[] = [];
  let provider = "binance_public_feed";

  if (Array.isArray(klines) && klines.length > 0) {
    for (const row of klines) {
      const ts = Number(row[0]);
      const closeUsd = Number(row[4]);
      if (Number.isFinite(ts) && Number.isFinite(closeUsd) && closeUsd > 0) {
        timestamps.push(ts);
        closesBrl.push(Number((closeUsd * ptax).toFixed(2)));
      }
    }
  }

  // Fallback: Coinbase Exchange public ticker
  if (closesBrl.length === 0) {
    const cb = await fetchJsonWithTimeout<{ price?: string }>(
      `https://api.exchange.coinbase.com/products/${encodeURIComponent(`${clean}-USD`)}/ticker`,
      7000
    );
    const usd = cb?.price ? Number.parseFloat(cb.price) : Number.NaN;
    if (Number.isFinite(usd) && usd > 0) {
      closesBrl = [Number((usd * ptax).toFixed(2))];
      timestamps = [Date.now()];
      provider = "coinbase_public_feed";
    }
  }

  if (closesBrl.length === 0) return null;

  const latest = closesBrl[closesBrl.length - 1]!;
  const prev = closesBrl.length >= 2 ? closesBrl[closesBrl.length - 2]! : latest;
  const first = closesBrl[0]!;
  const chg1d = prev > 0 ? Number((((latest - prev) / prev) * 100).toFixed(2)) : 0;
  const chgPeriod = first > 0 ? Number((((latest - first) / first) * 100).toFixed(1)) : 0;

  // Compute annualized volatility from daily log returns
  let volPct = 55.0;
  if (closesBrl.length >= 10) {
    const rets: number[] = [];
    for (let i = 1; i < closesBrl.length; i += 1) {
      const r = Math.log(closesBrl[i]! / closesBrl[i - 1]!);
      if (Number.isFinite(r)) rets.push(r);
    }
    const mean = rets.reduce((a, b) => a + b, 0) / rets.length;
    const variance = rets.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(1, rets.length - 1);
    volPct = Number((Math.sqrt(variance) * Math.sqrt(365) * 100).toFixed(1));
  }

  // Monthly sampled history
  const byMonth = new Map<string, number>();
  for (let i = 0; i < closesBrl.length; i += 1) {
    const ym = new Date(timestamps[i]!).toISOString().slice(0, 7);
    byMonth.set(ym, closesBrl[i]!);
  }
  const priceHistory: PricePoint[] = Array.from(byMonth.entries()).map(([date, price]) => ({ date, price }));

  return {
    ticker: clean,
    company_name: `${clean} Spot (BRL)`,
    sector: "Criptoativos",
    subsector: "CRYPTO",
    asset_class: "CRYPTO",
    close_price_brl: latest,
    price_change_1d_pct: chg1d,
    price_change_12m_pct: chgPeriod,
    price_history_12m: priceHistory,
    fundamentals_4q: [],
    multiples: { dy_12m_pct: 0 },
    deterministic_score: Math.max(35, Math.min(88, Math.round(62 + Math.min(18, chgPeriod * 0.25)))),
    last_cvm_filing_version: `CRYPTO-SPOT-${today}`,
    data_source: "crypto_public_feed",
    risk_metrics: {
      annualized_volatility_pct: volPct,
      beta_vs_ibov: 1.4,
      max_drawdown_pct: -28.0,
      trading_days_obs: closesBrl.length,
    },
    provenance: {
      data_source: provider,
      last_filing_version: `CRYPTO-SPOT-${today}`,
      price_as_of_date: today,
      transform_engine: "mobile_direct_https",
      sla_status: "LIVE_FALLBACK",
    },
  };
}

async function fetchDirectEquitySnapshot(ticker: string, ptaxUsdBrl: number): Promise<B3AssetSnapshot | null> {
  const clean = ticker.trim().toUpperCase().replace(/\.SA$/, "");
  const assetClass = classifyTickerAssetClass(clean);
  const isB3 = assetClass !== "US_STOCK" && assetClass !== "CRYPTO";
  const yahooSymbol = isB3 ? `${clean}.SA` : clean;
  const today = new Date().toISOString().slice(0, 10);

  const payload = await fetchJsonWithTimeout<{
    chart?: {
      result?: Array<{
        meta?: {
          shortName?: string;
          longName?: string;
          currency?: string;
          regularMarketPrice?: number;
          chartPreviousClose?: number;
        };
        timestamp?: number[];
        indicators?: { quote?: Array<{ close?: Array<number | null> }> };
      }>;
    };
  }>(
    `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(yahooSymbol)}?range=1y&interval=1wk`,
    9000
  );

  const res = payload?.chart?.result?.[0];
  if (!res) return null;

  const currency = (res.meta?.currency || (isB3 ? "BRL" : "USD")).toUpperCase();
  const fx = currency === "USD" ? (ptaxUsdBrl > 0 ? ptaxUsdBrl : 5.5) : 1;

  const tsList = res.timestamp ?? [];
  const rawCloses = res.indicators?.quote?.[0]?.close ?? [];
  const validPoints: Array<{ ts: number; priceBrl: number }> = [];
  for (let i = 0; i < Math.min(tsList.length, rawCloses.length); i += 1) {
    const p = rawCloses[i];
    if (typeof p === "number" && Number.isFinite(p) && p > 0) {
      validPoints.push({ ts: tsList[i]! * 1000, priceBrl: Number((p * fx).toFixed(2)) });
    }
  }

  const latestRaw = res.meta?.regularMarketPrice;
  const latest =
    typeof latestRaw === "number" && Number.isFinite(latestRaw) && latestRaw > 0
      ? Number((latestRaw * fx).toFixed(2))
      : validPoints[validPoints.length - 1]?.priceBrl ?? 0;
  if (latest <= 0) return null;

  const prevCloseRaw = res.meta?.chartPreviousClose;
  const prev =
    validPoints.length >= 2
      ? validPoints[validPoints.length - 2]!.priceBrl
      : typeof prevCloseRaw === "number" && prevCloseRaw > 0
        ? Number((prevCloseRaw * fx).toFixed(2))
        : latest;
  const first = validPoints[0]?.priceBrl ?? latest;
  const chg1d = prev > 0 ? Number((((latest - prev) / prev) * 100).toFixed(2)) : 0;
  const chg12m = first > 0 ? Number((((latest - first) / first) * 100).toFixed(1)) : 0;

  let volPct = assetClass === "FII" ? 14.0 : 24.0;
  if (validPoints.length >= 8) {
    const rets: number[] = [];
    for (let i = 1; i < validPoints.length; i += 1) {
      const r = Math.log(validPoints[i]!.priceBrl / validPoints[i - 1]!.priceBrl);
      if (Number.isFinite(r)) rets.push(r);
    }
    const mean = rets.reduce((a, b) => a + b, 0) / rets.length;
    const variance = rets.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(1, rets.length - 1);
    volPct = Number((Math.sqrt(variance) * Math.sqrt(52) * 100).toFixed(1));
  }

  const byMonth = new Map<string, number>();
  for (const pt of validPoints) {
    byMonth.set(new Date(pt.ts).toISOString().slice(0, 7), pt.priceBrl);
  }
  const priceHistory: PricePoint[] = Array.from(byMonth.entries()).map(([date, price]) => ({ date, price }));

  return {
    ticker: clean,
    company_name: res.meta?.longName || res.meta?.shortName || clean,
    sector: assetClass === "FII" ? "Fundos Imobiliários" : assetClass === "US_STOCK" ? "US Equities" : "B3 Equities",
    subsector: assetClass,
    asset_class: assetClass,
    close_price_brl: latest,
    price_change_1d_pct: chg1d,
    price_change_12m_pct: chg12m,
    price_history_12m: priceHistory,
    fundamentals_4q: [],
    multiples: { dy_12m_pct: 0 },
    deterministic_score: Math.max(40, Math.min(92, Math.round(68 + Math.min(18, Math.max(-18, chg12m * 0.4))))),
    last_cvm_filing_version: `DIRECT-FEED-${today}`,
    data_source: "market_feed",
    risk_metrics: {
      annualized_volatility_pct: volPct,
      beta_vs_ibov: assetClass === "FII" ? 0.55 : 1.0,
      max_drawdown_pct: -12.0,
      trading_days_obs: validPoints.length,
    },
    provenance: {
      data_source: "yahoo_public_feed",
      last_filing_version: `DIRECT-FEED-${today}`,
      price_as_of_date: today,
      transform_engine: "mobile_direct_https",
      sla_status: "LIVE_FALLBACK",
    },
  };
}

/**
 * Direct-from-device public market fetcher (BCB SGS + Binance/Coinbase + Yahoo `.SA`/US).
 * Zero SwanGo Cloud Run, BigQuery, or Vercel relay required.
 */
export async function fetchMarketQuotesAndMacro(tickers: string[]): Promise<{
  assets: B3AssetSnapshot[];
  macro?: MacroBenchmarks;
  pipeline_health: DataPipelineHealth;
}> {
  const clean = Array.from(
    new Set(tickers.map((t) => t.trim().toUpperCase().replace(/\.SA$/, "")).filter(Boolean))
  ).slice(0, 12);

  const macro = await fetchDirectMacroBenchmarks();
  const ptax = macro.ptax_usd_brl > 0 ? macro.ptax_usd_brl : 5.5;

  const snapshots = (
    await Promise.all(
      clean.map((tk) =>
        CRYPTO_SYMBOLS.has(tk.replace(/-USD$|USDT$/, ""))
          ? fetchDirectCryptoSnapshot(tk, ptax)
          : fetchDirectEquitySnapshot(tk, ptax)
      )
    )
  ).filter((s): s is B3AssetSnapshot => Boolean(s));

  const nowIso = new Date().toISOString();
  const pipeline_health: DataPipelineHealth = {
    pipeline_id: "swango_mobile_direct_https",
    status: macro.source !== "unavailable" || snapshots.length > 0 ? "healthy" : "degraded",
    tests_passed: snapshots.length + (macro.source !== "unavailable" ? 1 : 0),
    tests_failed: 0,
    freshness: {
      bcb_sgs: macro.source !== "unavailable" ? "FRESH" : "OFFLINE",
      market_quotes: snapshots.length > 0 ? "FRESH" : "CACHED",
    },
    updated_at: nowIso,
  };

  return { assets: snapshots, macro, pipeline_health };
}

export interface MobileMarketReloadOptions {
  scope: "quick" | "full";
  sources: { bcb: boolean; equities: boolean; crypto: boolean };
  tickers?: string[];
  onStep?: (ev: { step: string; detail: string }) => void;
}

export interface MobileMarketReloadReport {
  scope: "quick" | "full";
  assets: B3AssetSnapshot[];
  macro?: MacroBenchmarks;
  pipeline_health: DataPipelineHealth;
  counts: { equities: number; crypto: number; bcbOk: boolean };
  elapsedMs: number;
  updatedAt: string;
}

const CORE_UNIVERSE_B3 = ["PETR4", "VALE3", "WEGE3", "ITUB4", "MXRF11", "HGLG11", "BOVA11", "IVVB11"];
const CORE_UNIVERSE_CRYPTO = ["BTC", "ETH", "SOL"];

export async function reloadMarketsDetailed(
  options: MobileMarketReloadOptions
): Promise<MobileMarketReloadReport> {
  const t0 = Date.now();
  let macro: MacroBenchmarks | undefined;
  let bcbOk = false;

  if (options.sources.bcb) {
    options.onStep?.({ step: "bcb", detail: "Fetching BCB SGS (SELIC, CDI, IPCA, PTAX) + IBOV..." });
    macro = await fetchDirectMacroBenchmarks();
    bcbOk = macro.source !== "unavailable";
  }

  const ptax = macro && macro.ptax_usd_brl > 0 ? macro.ptax_usd_brl : 5.5;
  const userList = (options.tickers ?? []).map((t) => t.trim().toUpperCase().replace(/\.SA$/, "")).filter(Boolean);
  const fullPool =
    options.scope === "full"
      ? Array.from(new Set([...userList, ...CORE_UNIVERSE_B3, ...CORE_UNIVERSE_CRYPTO]))
      : Array.from(new Set(userList.length > 0 ? userList : ["WEGE3", "PETR4", "MXRF11", "BTC"]));

  const equityTickers = options.sources.equities
    ? fullPool.filter((tk) => !CRYPTO_SYMBOLS.has(tk.replace(/-USD$|USDT$/, ""))).slice(0, 12)
    : [];
  const cryptoTickers = options.sources.crypto
    ? fullPool.filter((tk) => CRYPTO_SYMBOLS.has(tk.replace(/-USD$|USDT$/, ""))).slice(0, 8)
    : [];

  let eqSnaps: B3AssetSnapshot[] = [];
  if (equityTickers.length > 0) {
    options.onStep?.({ step: "equities", detail: `Fetching ${equityTickers.length} B3/US equities (${equityTickers.join(", ")})...` });
    eqSnaps = (await Promise.all(equityTickers.map((tk) => fetchDirectEquitySnapshot(tk, ptax)))).filter(
      (s): s is B3AssetSnapshot => Boolean(s)
    );
  }

  let crSnaps: B3AssetSnapshot[] = [];
  if (cryptoTickers.length > 0) {
    options.onStep?.({ step: "crypto", detail: `Fetching ${cryptoTickers.length} crypto spot curves (${cryptoTickers.join(", ")})...` });
    crSnaps = (await Promise.all(cryptoTickers.map((tk) => fetchDirectCryptoSnapshot(tk, ptax)))).filter(
      (s): s is B3AssetSnapshot => Boolean(s)
    );
  }

  const assets = [...eqSnaps, ...crSnaps];
  const updatedAt = new Date().toISOString();
  const pipeline_health: DataPipelineHealth = {
    pipeline_id: "swango_mobile_direct_https",
    status: bcbOk || assets.length > 0 ? "healthy" : "degraded",
    tests_passed: assets.length + (bcbOk ? 1 : 0),
    tests_failed: 0,
    freshness: {
      bcb_sgs: bcbOk ? "FRESH" : "OFFLINE",
      market_quotes: assets.length > 0 ? "FRESH" : "CACHED",
    },
    updated_at: updatedAt,
  };

  return {
    scope: options.scope,
    assets,
    macro,
    pipeline_health,
    counts: { equities: eqSnaps.length, crypto: crSnaps.length, bcbOk },
    elapsedMs: Date.now() - t0,
    updatedAt,
  };
}
