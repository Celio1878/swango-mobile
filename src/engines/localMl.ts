import type { B3AssetSnapshot, CashflowEntry, PricePoint } from "./types";

export interface MobileForecastResult {
  ticker: string;
  observations: number;
  trainSamples: number;
  testSamples: number;
  selectedModel: "ridge_ar" | "ewma_drift";
  naiveMaeBrl: number;
  ridgeMaeBrl: number;
  ridgeRmseBrl: number;
  ewmaVolPct: number;
  cone: Array<{ label: string; p10Brl: number; p50Brl: number; p90Brl: number }>;
}

export interface MobileClusterResult {
  assetsAnalyzed: number;
  selectedK: number;
  silhouetteScore: number;
  clusters: Array<{
    clusterId: number;
    label: string;
    members: string[];
    avgReturn12mPct: number;
    avgVolPct: number;
    avgDy12mPct: number;
  }>;
  points: Array<{
    ticker: string;
    clusterId: number;
    clusterLabel: string;
    pc1: number;
    pc2: number;
    return12mPct: number;
    volPct: number;
  }>;
}

export interface MobileAnomalyResult {
  mode: "market" | "cashflow";
  target: string;
  observations: number;
  anomaliesCount: number;
  privacyVeiled: boolean;
  flagged: Array<{
    date: string;
    label: string;
    amountBrl: number | null;
    robustZScore: number;
    severity: "medium" | "high";
    reason: string;
  }>;
}

function solveLinear(A: number[][], b: number[]): number[] {
  const n = A.length;
  const M = A.map((row, i) => [...row, b[i]!]);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let r = col + 1; r < n; r++) {
      if (Math.abs(M[r]![col]!) > Math.abs(M[pivot]![col]!)) pivot = r;
    }
    [M[col], M[pivot]] = [M[pivot]!, M[col]!];
    const div = Math.abs(M[col]![col]!) < 1e-9 ? 1e-9 : M[col]![col]!;
    for (let c = col; c <= n; c++) M[col]![c]! /= div;
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const factor = M[r]![col]!;
      for (let c = col; c <= n; c++) M[r]![c]! -= factor * M[col]![c]!;
    }
  }
  return M.map((row) => row[n]!);
}

function fitRidge(X: number[][], y: number[], alpha = 2.5): number[] {
  const p = X[0]!.length;
  const XtX = Array.from({ length: p }, (_, i) => Array.from({ length: p }, (_, j) => (i === j ? alpha : 0)));
  const Xty = Array.from({ length: p }, () => 0);
  for (let r = 0; r < X.length; r++) {
    for (let i = 0; i < p; i++) {
      Xty[i]! += X[r]![i]! * y[r]!;
      for (let j = 0; j < p; j++) XtX[i]![j]! += X[r]![i]! * X[r]![j]!;
    }
  }
  return solveLinear(XtX, Xty);
}

export function runMobileForecast(
  ticker: string,
  history: PricePoint[],
  horizonPeriods = 6
): MobileForecastResult {
  const clean = history.filter((p) => Number.isFinite(p.price) && p.price > 0);
  if (clean.length < 4) {
    throw new Error(`Need at least 4 price points for ${ticker} ML forecast.`);
  }
  const prices = clean.map((p) => p.price);
  const rets: number[] = [];
  for (let i = 1; i < prices.length; i++) {
    rets.push((prices[i]! - prices[i - 1]!) / Math.max(prices[i - 1]!, 1e-9));
  }

  let ewmaVar = rets.reduce((s, r) => s + r * r, 0) / Math.max(1, rets.length);
  for (const r of rets) ewmaVar = 0.94 * ewmaVar + 0.06 * r * r;
  const sigma = Math.max(0.01, Math.min(0.1, Math.sqrt(Math.max(ewmaVar, 1e-6))));

  const X: number[][] = [];
  const y: number[] = [];
  const basePx: number[] = [];
  const actualPx: number[] = [];
  for (let i = 2; i < rets.length; i++) {
    X.push([1, rets[i - 1]!, rets[i - 2]!]);
    y.push(rets[i]!);
    basePx.push(prices[i]!);
    actualPx.push(prices[i + 1]!);
  }

  let trainSamples = Math.max(1, clean.length - 1);
  let testSamples = 1;
  let naiveMae = 0;
  let ridgeMae = 0;
  let ridgeRmse = 0;
  let weights = [0, 0, 0];
  let selectedModel: "ridge_ar" | "ewma_drift" = "ewma_drift";

  if (X.length >= 3) {
    const split = Math.max(2, Math.min(X.length - 1, Math.floor(X.length * 0.75)));
    trainSamples = split;
    testSamples = X.length - split;
    weights = fitRidge(X.slice(0, split), y.slice(0, split), 2.5);
    const fullW = fitRidge(X, y, 2.5);

    const testActual = actualPx.slice(split);
    const testBase = basePx.slice(split);
    const preds = X.slice(split).map((row, idx) => {
      const rPred = Math.max(-0.25, Math.min(0.25, row[0]! * weights[0]! + row[1]! * weights[1]! + row[2]! * weights[2]!));
      return testBase[idx]! * (1 + rPred);
    });
    naiveMae = Number((testActual.reduce((s, a, i) => s + Math.abs(a - testBase[i]!), 0) / testActual.length).toFixed(2));
    ridgeMae = Number((testActual.reduce((s, a, i) => s + Math.abs(a - preds[i]!), 0) / testActual.length).toFixed(2));
    ridgeRmse = Number(
      Math.sqrt(testActual.reduce((s, a, i) => s + (a - preds[i]!) ** 2, 0) / testActual.length).toFixed(2)
    );
    weights = fullW;
    selectedModel = "ridge_ar";
  }

  const rollRets = [...rets];
  let cur = prices[prices.length - 1]!;
  const steps = Math.max(3, Math.min(horizonPeriods, 12));
  const cone = Array.from({ length: steps }, (_, idx) => {
    const r1 = rollRets[rollRets.length - 1] ?? 0;
    const r2 = rollRets[rollRets.length - 2] ?? r1;
    const dr =
      selectedModel === "ridge_ar"
        ? Math.max(-0.1, Math.min(0.1, (weights[0]! + weights[1]! * r1 + weights[2]! * r2) * 0.8 ** idx))
        : 0;
    cur = cur * (1 + dr);
    rollRets.push(dr);
    const spread = sigma * Math.sqrt(idx + 1) * 1.2816;
    return {
      label: `M+${idx + 1}`,
      p10Brl: Number(Math.max(0.01, cur * Math.exp(-spread)).toFixed(2)),
      p50Brl: Number(cur.toFixed(2)),
      p90Brl: Number((cur * Math.exp(spread)).toFixed(2)),
    };
  });

  return {
    ticker,
    observations: clean.length,
    trainSamples,
    testSamples,
    selectedModel,
    naiveMaeBrl: naiveMae,
    ridgeMaeBrl: ridgeMae,
    ridgeRmseBrl: ridgeRmse,
    ewmaVolPct: Number((sigma * 100).toFixed(2)),
    cone,
  };
}

function sqDist(a: number[], b: number[]): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += (a[i]! - b[i]!) ** 2;
  return s;
}

export function runMobileRegimeClustering(assets: B3AssetSnapshot[]): MobileClusterResult {
  if (assets.length < 3) {
    throw new Error("Need at least 3 tracked assets for mobile K-Means clustering.");
  }
  const raw = assets.map((a) => [
    a.price_change_12m_pct,
    a.risk_metrics?.annualized_volatility_pct ?? (a.asset_class === "CRYPTO" ? 52 : a.asset_class === "FII" ? 12 : 22),
    a.multiples.dy_12m_pct,
  ]);
  const X = raw.map((r) => [...r]);
  for (let d = 0; d < 3; d++) {
    const mean = raw.reduce((s, r) => s + r[d]!, 0) / raw.length;
    const std = Math.sqrt(raw.reduce((s, r) => s + (r[d]! - mean) ** 2, 0) / raw.length) || 1;
    for (let i = 0; i < raw.length; i++) X[i]![d] = (raw[i]![d]! - mean) / std;
  }

  const k = Math.min(3, assets.length - 1);
  const centroids = [[...X[0]!]];
  while (centroids.length < k) {
    let bestI = 0;
    let bestD = -1;
    for (let i = 0; i < X.length; i++) {
      const md = Math.min(...centroids.map((c) => sqDist(X[i]!, c)));
      if (md > bestD) {
        bestD = md;
        bestI = i;
      }
    }
    centroids.push([...X[bestI]!]);
  }
  let labels = new Array<number>(X.length).fill(0);
  for (let it = 0; it < 20; it++) {
    const next = X.map((row) => {
      let bestC = 0;
      let bestD = Infinity;
      for (let c = 0; c < k; c++) {
        const d = sqDist(row, centroids[c]!);
        if (d < bestD) {
          bestD = d;
          bestC = c;
        }
      }
      return bestC;
    });
    labels = next;
    for (let c = 0; c < k; c++) {
      const members = X.filter((_, i) => labels[i] === c);
      if (!members.length) continue;
      for (let d = 0; d < 3; d++) centroids[c]![d] = members.reduce((s, m) => s + m[d]!, 0) / members.length;
    }
  }

  let silSum = 0;
  for (let i = 0; i < X.length; i++) {
    const own = labels[i]!;
    const same = X.filter((_, j) => j !== i && labels[j] === own);
    const a = same.length ? same.reduce((s, r) => s + Math.sqrt(sqDist(X[i]!, r)), 0) / same.length : 0;
    const others: number[] = [];
    for (let c = 0; c < k; c++) {
      if (c === own) continue;
      const m = X.filter((_, j) => labels[j] === c);
      if (m.length) others.push(m.reduce((s, r) => s + Math.sqrt(sqDist(X[i]!, r)), 0) / m.length);
    }
    const b = others.length ? Math.min(...others) : a;
    const den = Math.max(a, b);
    silSum += den > 1e-9 ? (b - a) / den : 0;
  }

  const labelFor = (ret: number, vol: number, dy: number) => {
    if (dy >= 7 && vol < 24) return "Income / Defenders";
    if (vol >= 35) return "High-Volatility Regime";
    if (ret >= 10) return "Growth / Quality Leaders";
    return "Balanced Regime";
  };

  const clusters: MobileClusterResult["clusters"] = [];
  const labelMap = new Map<number, string>();
  for (let cid = 0; cid < k; cid++) {
    const idxs = labels.map((l, i) => (l === cid ? i : -1)).filter((i) => i >= 0);
    if (!idxs.length) continue;
    const ret = Number((idxs.reduce((s, i) => s + raw[i]![0]!, 0) / idxs.length).toFixed(1));
    const vol = Number((idxs.reduce((s, i) => s + raw[i]![1]!, 0) / idxs.length).toFixed(1));
    const dy = Number((idxs.reduce((s, i) => s + raw[i]![2]!, 0) / idxs.length).toFixed(1));
    const lbl = labelFor(ret, vol, dy);
    labelMap.set(cid, lbl);
    clusters.push({
      clusterId: cid,
      label: lbl,
      members: idxs.map((i) => assets[i]!.ticker),
      avgReturn12mPct: ret,
      avgVolPct: vol,
      avgDy12mPct: dy,
    });
  }

  return {
    assetsAnalyzed: assets.length,
    selectedK: clusters.length,
    silhouetteScore: Number((silSum / X.length).toFixed(3)),
    clusters,
    points: assets.map((a, i) => ({
      ticker: a.ticker,
      clusterId: labels[i]!,
      clusterLabel: labelMap.get(labels[i]!) || `Regime ${labels[i]! + 1}`,
      pc1: Number((X[i]![0]! * 0.7 + X[i]![2]! * 0.3).toFixed(2)),
      pc2: Number((X[i]![1]!).toFixed(2)),
      return12mPct: Number(raw[i]![0]!.toFixed(1)),
      volPct: Number(raw[i]![1]!.toFixed(1)),
    })),
  };
}

export function runMobileAnomalyDetection(params: {
  mode: "market" | "cashflow";
  ticker?: string;
  history?: PricePoint[];
  entries?: CashflowEntry[];
  privacyVeiled?: boolean;
}): MobileAnomalyResult {
  if (params.mode === "cashflow") {
    const entries = params.entries ?? [];
    if (entries.length < 4) {
      return {
        mode: "cashflow",
        target: "CASHFLOW",
        observations: entries.length,
        anomaliesCount: 0,
        privacyVeiled: Boolean(params.privacyVeiled),
        flagged: [],
      };
    }
    const vals = entries.map((e) => e.amount_brl);
    const sorted = [...vals].sort((a, b) => a - b);
    const med = sorted[Math.floor(sorted.length / 2)] ?? 0;
    const devs = vals.map((v) => Math.abs(v - med)).sort((a, b) => a - b);
    const mad = Math.max(1, devs[Math.floor(devs.length / 2)] ?? 1);
    const flagged: MobileAnomalyResult["flagged"] = [];
    for (const e of entries) {
      const z = (e.amount_brl - med) / (1.4826 * mad);
      if (z >= 2.6) {
        flagged.push({
          date: e.occurred_on,
          label: e.description,
          amountBrl: params.privacyVeiled ? null : Number(e.amount_brl.toFixed(2)),
          robustZScore: Number(z.toFixed(2)),
          severity: z >= 3.5 ? "high" : "medium",
          reason: `${e.category} outlier exceeded robust MAD sigma (z=${z.toFixed(2)}).`,
        });
      }
    }
    flagged.sort((a, b) => b.robustZScore - a.robustZScore);
    return {
      mode: "cashflow",
      target: "CASHFLOW",
      observations: entries.length,
      anomaliesCount: flagged.length,
      privacyVeiled: Boolean(params.privacyVeiled),
      flagged: flagged.slice(0, 10),
    };
  }

  const pts = (params.history ?? []).filter((p) => Number.isFinite(p.price) && p.price > 0);
  if (pts.length < 4) {
    return {
      mode: "market",
      target: params.ticker || "ASSET",
      observations: pts.length,
      anomaliesCount: 0,
      privacyVeiled: Boolean(params.privacyVeiled),
      flagged: [],
    };
  }
  const rets: number[] = [];
  for (let i = 1; i < pts.length; i++) {
    rets.push((pts[i]!.price - pts[i - 1]!.price) / Math.max(pts[i - 1]!.price, 1e-9));
  }
  const sorted = [...rets].sort((a, b) => a - b);
  const med = sorted[Math.floor(sorted.length / 2)] ?? 0;
  const devs = rets.map((r) => Math.abs(r - med)).sort((a, b) => a - b);
  const mad = Math.max(1e-4, devs[Math.floor(devs.length / 2)] ?? 0.01);

  const flagged: MobileAnomalyResult["flagged"] = [];
  for (let i = 0; i < rets.length; i++) {
    const z = (rets[i]! - med) / (1.4826 * mad);
    if (Math.abs(z) >= 2.5) {
      flagged.push({
        date: pts[i + 1]!.date,
        label: params.ticker || "ASSET",
        amountBrl: Number(pts[i + 1]!.price.toFixed(2)),
        robustZScore: Number(z.toFixed(2)),
        severity: Math.abs(z) >= 3.4 ? "high" : "medium",
        reason: `Period move ${(rets[i]! * 100).toFixed(1)}% exceeded 2.5 MAD sigma.`,
      });
    }
  }
  return {
    mode: "market",
    target: params.ticker || "ASSET",
    observations: rets.length,
    anomaliesCount: flagged.length,
    privacyVeiled: false,
    flagged: flagged.slice(0, 10),
  };
}
