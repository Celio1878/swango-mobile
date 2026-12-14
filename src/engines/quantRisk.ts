import { round } from "./math";
import type { AssetClass, B3AssetSnapshot, PortfolioHolding } from "./types";

export interface CorrelationAlert {
  existing_ticker: string;
  correlation: number;
  existing_weight_pct: number;
  severity: "LOW" | "MODERATE" | "HIGH";
}

export interface PreTradeRiskResult {
  ticker: string;
  pre_volatility_pct: number;
  post_volatility_pct: number;
  pre_beta_vs_ibov: number;
  post_beta_vs_ibov: number;
  pre_sharpe_vs_cdi: number;
  post_sharpe_vs_cdi: number;
  pre_sector_hhi: number;
  post_sector_hhi: number;
  post_sector_weight_pct: number;
  post_ticker_weight_pct: number;
  correlation_alerts: CorrelationAlert[];
  correlation_matrix: Record<string, Record<string, number>>;
  risk_verdict: "DIVERSIFIES" | "NEUTRAL" | "CONCENTRATES";
  summary: string;
}

const DEFAULT_VOL_BY_CLASS: Record<AssetClass, number> = {
  STOCK: 28,
  FII: 14,
  ETF: 20,
  BDR: 26,
  US_STOCK: 24,
  CRYPTO: 68,
};

const DEFAULT_BETA_BY_CLASS: Record<AssetClass, number> = {
  STOCK: 1.0,
  FII: 0.45,
  ETF: 0.95,
  BDR: 0.65,
  US_STOCK: 0.6,
  CRYPTO: 1.35,
};

function extractMonthlyReturns(asset: B3AssetSnapshot): Record<string, number> {
  const pts = asset.price_history_12m ?? [];
  const out: Record<string, number> = {};
  for (let i = 1; i < pts.length; i += 1) {
    const prev = pts[i - 1]?.price ?? 0;
    const curr = pts[i]?.price ?? 0;
    if (prev > 0 && curr > 0) {
      out[pts[i].date] = (curr - prev) / prev;
    }
  }
  return out;
}

function pearsonCorr(a: Record<string, number>, b: Record<string, number>): number | null {
  const keys = Object.keys(a).filter((k) => k in b).sort();
  if (keys.length < 4) return null;
  const xs = keys.map((k) => a[k]);
  const ys = keys.map((k) => b[k]);
  const mx = xs.reduce((s, v) => s + v, 0) / xs.length;
  const my = ys.reduce((s, v) => s + v, 0) / ys.length;
  let num = 0;
  let dx = 0;
  let dy = 0;
  for (let i = 0; i < xs.length; i += 1) {
    num += (xs[i] - mx) * (ys[i] - my);
    dx += (xs[i] - mx) ** 2;
    dy += (ys[i] - my) ** 2;
  }
  const denom = Math.sqrt(dx) * Math.sqrt(dy);
  if (denom <= 0) return null;
  return round(Math.max(-1, Math.min(1, num / denom)), 3);
}

function assetVolBetaReturn(
  asset: B3AssetSnapshot | undefined,
  assetClass: AssetClass
): [number, number, number] {
  if (asset?.risk_metrics && asset.risk_metrics.annualized_volatility_pct > 0) {
    return [
      asset.risk_metrics.annualized_volatility_pct,
      asset.risk_metrics.beta_vs_ibov ?? DEFAULT_BETA_BY_CLASS[assetClass],
      asset.price_change_12m_pct,
    ];
  }
  if (asset && asset.price_history_12m.length >= 3) {
    const rets = Object.values(extractMonthlyReturns(asset));
    if (rets.length >= 2) {
      const mean = rets.reduce((s, v) => s + v, 0) / rets.length;
      const variance = rets.reduce((s, v) => s + (v - mean) ** 2, 0) / (rets.length - 1);
      const vol = round(Math.sqrt(variance) * Math.sqrt(12) * 100, 2);
      return [Math.max(5, vol), DEFAULT_BETA_BY_CLASS[assetClass], asset.price_change_12m_pct];
    }
  }
  return [
    DEFAULT_VOL_BY_CLASS[assetClass] ?? 25,
    DEFAULT_BETA_BY_CLASS[assetClass] ?? 1.0,
    asset?.price_change_12m_pct ?? 10,
  ];
}

function lookupCorrelation(
  t1: string,
  t2: string,
  catalogMap: Map<string, B3AssetSnapshot>,
  returnsMap: Map<string, Record<string, number>>
): number {
  if (t1 === t2) return 1;
  const a1 = catalogMap.get(t1);
  const a2 = catalogMap.get(t2);
  const peer1 = a1?.correlations?.find((c) => c.peer_ticker.toUpperCase() === t2);
  if (peer1) return round(Math.max(-1, Math.min(1, peer1.correlation)), 3);
  const peer2 = a2?.correlations?.find((c) => c.peer_ticker.toUpperCase() === t1);
  if (peer2) return round(Math.max(-1, Math.min(1, peer2.correlation)), 3);

  const histCorr = pearsonCorr(returnsMap.get(t1) ?? {}, returnsMap.get(t2) ?? {});
  if (histCorr !== null) return histCorr;

  if (a1 && a2) {
    if (a1.sector === a2.sector && a1.asset_class === a2.asset_class) return 0.65;
    if (a1.asset_class === a2.asset_class) return 0.45;
  }
  return 0.25;
}

function computeSectorHhi(sectorValues: Map<string, number>): number {
  let total = 0;
  for (const v of sectorValues.values()) if (v > 0) total += v;
  if (total <= 0) return 0;
  let hhi = 0;
  for (const v of sectorValues.values()) {
    if (v > 0) hhi += ((v / total) * 100) ** 2;
  }
  return round(hhi, 1);
}

function portfolioStats(
  weights: Record<string, number>,
  vols: Record<string, number>,
  betas: Record<string, number>,
  expReturns: Record<string, number>,
  matrix: Record<string, Record<string, number>>,
  cdiAnnualPct: number
): [number, number, number] {
  const tickers = Object.keys(weights).filter((t) => weights[t] > 0);
  if (tickers.length === 0) return [0, 0, 0];
  let variance = 0;
  let beta = 0;
  let ret = 0;
  for (const t1 of tickers) {
    const w1 = weights[t1];
    const v1 = (vols[t1] ?? 25) / 100;
    beta += w1 * (betas[t1] ?? 1);
    ret += w1 * (expReturns[t1] ?? 0);
    for (const t2 of tickers) {
      const w2 = weights[t2];
      const v2 = (vols[t2] ?? 25) / 100;
      const corr = matrix[t1]?.[t2] ?? (t1 === t2 ? 1 : 0.35);
      variance += w1 * w2 * v1 * v2 * corr;
    }
  }
  const volPct = round(Math.sqrt(Math.max(0, variance)) * 100, 2);
  const sharpe = volPct > 0 ? round((ret - cdiAnnualPct) / volPct, 2) : 0;
  return [volPct, round(beta, 2), sharpe];
}

export function evaluatePreTradeRisk(params: {
  proposedAsset: B3AssetSnapshot;
  proposedAmountBrl: number;
  holdings: PortfolioHolding[];
  catalog: B3AssetSnapshot[];
  cdiAnnualPct?: number;
}): PreTradeRiskResult {
  const prop = params.proposedAsset;
  const propTicker = prop.ticker.trim().toUpperCase();
  const cdi = params.cdiAnnualPct && params.cdiAnnualPct > 0 ? params.cdiAnnualPct : 10.5;

  const catalogMap = new Map<string, B3AssetSnapshot>();
  for (const a of params.catalog) catalogMap.set(a.ticker.trim().toUpperCase(), a);
  catalogMap.set(propTicker, prop);

  const preValues = new Map<string, number>();
  const preSectors = new Map<string, number>();
  const classByTicker = new Map<string, AssetClass>([[propTicker, prop.asset_class]]);

  for (const h of params.holdings) {
    const t = h.ticker.trim().toUpperCase();
    const val = Math.max(0, h.quantity * h.current_price_brl);
    if (val <= 0) continue;
    preValues.set(t, (preValues.get(t) ?? 0) + val);
    const sec = catalogMap.get(t)?.sector || h.sector || "Outros";
    preSectors.set(sec, (preSectors.get(sec) ?? 0) + val);
    classByTicker.set(t, h.asset_class);
  }

  const postValues = new Map(preValues);
  postValues.set(propTicker, (postValues.get(propTicker) ?? 0) + Math.max(0, params.proposedAmountBrl));

  const postSectors = new Map(preSectors);
  const propSector = prop.sector || "Outros";
  postSectors.set(propSector, (postSectors.get(propSector) ?? 0) + Math.max(0, params.proposedAmountBrl));

  const allTickers = Array.from(postValues.keys()).sort();
  const returnsMap = new Map<string, Record<string, number>>();
  for (const t of allTickers) {
    const snap = catalogMap.get(t);
    if (snap) returnsMap.set(t, extractMonthlyReturns(snap));
  }

  const corrMatrix: Record<string, Record<string, number>> = {};
  for (const t1 of allTickers) {
    corrMatrix[t1] = {};
    for (const t2 of allTickers) {
      corrMatrix[t1][t2] = lookupCorrelation(t1, t2, catalogMap, returnsMap);
    }
  }

  const vols: Record<string, number> = {};
  const betas: Record<string, number> = {};
  const expReturns: Record<string, number> = {};
  for (const t of allTickers) {
    const [v, b, r] = assetVolBetaReturn(catalogMap.get(t), classByTicker.get(t) ?? "STOCK");
    vols[t] = v;
    betas[t] = b;
    expReturns[t] = r;
  }

  let preTotal = 0;
  for (const v of preValues.values()) preTotal += v;
  let postTotal = 0;
  for (const v of postValues.values()) postTotal += v;

  const preWeights: Record<string, number> = {};
  const postWeights: Record<string, number> = {};
  for (const t of allTickers) {
    preWeights[t] = preTotal > 0 ? (preValues.get(t) ?? 0) / preTotal : 0;
    postWeights[t] = postTotal > 0 ? (postValues.get(t) ?? 0) / postTotal : 0;
  }

  const [preVol, preBeta, preSharpe] = portfolioStats(preWeights, vols, betas, expReturns, corrMatrix, cdi);
  const [postVol, postBeta, postSharpe] = portfolioStats(postWeights, vols, betas, expReturns, corrMatrix, cdi);

  const preHhi = computeSectorHhi(preSectors);
  const postHhi = computeSectorHhi(postSectors);
  const postSectorWeightPct =
    postTotal > 0 ? round(((postSectors.get(propSector) ?? 0) / postTotal) * 100, 1) : 100;
  const postTickerWeightPct =
    postTotal > 0 ? round(((postValues.get(propTicker) ?? 0) / postTotal) * 100, 1) : 100;

  const alerts: CorrelationAlert[] = [];
  for (const existing of allTickers) {
    const w = preWeights[existing] ?? 0;
    if (existing === propTicker || w <= 0) continue;
    const c = corrMatrix[propTicker]?.[existing] ?? 0;
    const severity = c >= 0.75 ? "HIGH" : c >= 0.55 ? "MODERATE" : "LOW";
    if (severity !== "LOW") {
      alerts.push({
        existing_ticker: existing,
        correlation: c,
        existing_weight_pct: round(w * 100, 1),
        severity,
      });
    }
  }
  alerts.sort((a, b) => b.correlation - a.correlation);

  const highAlerts = alerts.filter((a) => a.severity === "HIGH");
  let riskVerdict: "DIVERSIFIES" | "NEUTRAL" | "CONCENTRATES" = "NEUTRAL";
  let summary = "";

  if (
    highAlerts.length > 0 ||
    postTickerWeightPct > 25 ||
    (preTotal > 0 && postSectorWeightPct > 45 && postHhi >= preHhi) ||
    (preTotal > 0 && postVol > preVol + 2)
  ) {
    riskVerdict = "CONCENTRATES";
    const topTxt =
      highAlerts.length > 0 ? ` Correlação alta com ${highAlerts[0].existing_ticker}.` : "";
    summary = `${propTicker} aumenta a concentração: peso final ${postTickerWeightPct.toFixed(1)}% (setor ${propSector}: ${postSectorWeightPct.toFixed(1)}%).${topTxt}`;
  } else if (preTotal > 0 && (postVol < preVol - 0.4 || postHhi < preHhi - 120)) {
    riskVerdict = "DIVERSIFIES";
    summary = `${propTicker} diversifica a carteira: volatilidade estimada vai de ${preVol.toFixed(1)}% para ${postVol.toFixed(1)}%.`;
  } else {
    riskVerdict = "NEUTRAL";
    summary = `Impacto equilibrado para ${propTicker}: volatilidade estimada em ${postVol.toFixed(1)}% ao ano.`;
  }

  return {
    ticker: propTicker,
    pre_volatility_pct: preVol,
    post_volatility_pct: postVol,
    pre_beta_vs_ibov: preBeta,
    post_beta_vs_ibov: postBeta,
    pre_sharpe_vs_cdi: preSharpe,
    post_sharpe_vs_cdi: postSharpe,
    pre_sector_hhi: preHhi,
    post_sector_hhi: postHhi,
    post_sector_weight_pct: postSectorWeightPct,
    post_ticker_weight_pct: postTickerWeightPct,
    correlation_alerts: alerts.slice(0, 6),
    correlation_matrix: corrMatrix,
    risk_verdict: riskVerdict,
    summary,
  };
}
