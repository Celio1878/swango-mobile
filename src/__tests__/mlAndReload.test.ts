import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  runMobileAnomalyDetection,
  runMobileForecast,
  runMobileRegimeClustering,
} from "../engines/localMl";
import type { B3AssetSnapshot, CashflowEntry, PricePoint } from "../engines/types";

function makeSeries(n = 12, spikeIdx?: number): PricePoint[] {
  const out: PricePoint[] = [];
  let px = 30;
  for (let i = 0; i < n; i++) {
    const r = i === spikeIdx ? 0.25 : i % 2 === 0 ? 0.015 : -0.005;
    px *= 1 + r;
    out.push({ date: `2026-${String((i % 12) + 1).padStart(2, "0")}`, price: Number(px.toFixed(2)) });
  }
  return out;
}

function makeAssets(): B3AssetSnapshot[] {
  const specs: Array<[string, B3AssetSnapshot["asset_class"], number, number, number, number]> = [
    ["WEGE3", "STOCK", 52, 22, 1.4, 21],
    ["ITUB4", "STOCK", 36, 14, 7.2, 19],
    ["MXRF11", "FII", 10.1, 4, 11.4, 9.5],
    ["BTC", "CRYPTO", 520000, 68, 0, 56],
  ];
  return specs.map(([ticker, asset_class, close_price_brl, price_change_12m_pct, dy_12m_pct, vol]) => ({
    ticker,
    company_name: ticker,
    sector: "B3",
    subsector: asset_class,
    asset_class,
    close_price_brl,
    price_change_1d_pct: 0.4,
    price_change_12m_pct,
    price_history_12m: makeSeries(12),
    fundamentals_4q: [],
    multiples: { dy_12m_pct, p_l: 10, roe_pct: 18 },
    risk_metrics: {
      annualized_volatility_pct: vol,
      max_drawdown_pct: -vol * 0.5,
      trading_days_obs: 252,
    },
    deterministic_score: 76,
    last_cvm_filing_version: "TEST",
    data_source: "market_feed",
  }));
}

describe("SwanGo Mobile v1.0.0 On-Device ML & Version Guard", () => {
  test("keeps mobile package.json on unreleased v1.0.0", () => {
    const pkg = JSON.parse(readFileSync(join(import.meta.dir, "../../package.json"), "utf-8")) as {
      version: string;
    };
    expect(pkg.version).toBe("1.0.0");
  });

  test("runMobileForecast maintains chronological split & ordered P10 <= P50 <= P90 cones", () => {
    const fc = runMobileForecast("WEGE3", makeSeries(12), 6);
    expect(fc.trainSamples).toBeGreaterThan(0);
    expect(fc.testSamples).toBeGreaterThan(0);
    expect(fc.cone.length).toBe(6);
    for (const pt of fc.cone) {
      expect(pt.p10Brl).toBeLessThanOrEqual(pt.p50Brl);
      expect(pt.p50Brl).toBeLessThanOrEqual(pt.p90Brl);
    }
  });

  test("runMobileRegimeClustering & runMobileAnomalyDetection preserve Privacy Veil", () => {
    const cl = runMobileRegimeClustering(makeAssets());
    expect(cl.assetsAnalyzed).toBe(4);
    expect(cl.selectedK).toBeGreaterThanOrEqual(2);

    const entries: CashflowEntry[] = [
      { id: "1", occurred_on: "2026-12-01", competence_month: "2026-12", entry_type: "expense", category: "Food", description: "Grocery", amount_brl: 210, is_essential: true, source_type: "manual", verification_status: "verified" },
      { id: "2", occurred_on: "2026-12-02", competence_month: "2026-12", entry_type: "expense", category: "Food", description: "Bakery", amount_brl: 40, is_essential: true, source_type: "manual", verification_status: "verified" },
      { id: "3", occurred_on: "2026-12-03", competence_month: "2026-12", entry_type: "expense", category: "Food", description: "Lunch", amount_brl: 90, is_essential: true, source_type: "manual", verification_status: "verified" },
      { id: "4", occurred_on: "2026-12-04", competence_month: "2026-12", entry_type: "expense", category: "Food", description: "Market", amount_brl: 250, is_essential: true, source_type: "manual", verification_status: "verified" },
      { id: "5", occurred_on: "2026-12-05", competence_month: "2026-12", entry_type: "expense", category: "Food", description: "Huge Event", amount_brl: 4200, is_essential: false, source_type: "manual", verification_status: "verified" },
    ];
    const anom = runMobileAnomalyDetection({ mode: "cashflow", entries, privacyVeiled: true });
    expect(anom.anomaliesCount).toBeGreaterThanOrEqual(1);
    expect(anom.flagged.every((f) => f.amountBrl === null)).toBe(true);
  });
});
