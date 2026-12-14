import type {
  B3AssetSnapshot,
  CashflowEntry,
  PortfolioHolding,
  TradeRecord,
} from "../engines/types";

export interface LocalFinancialRagChunk {
  id: string;
  source: string;
  citation: string;
  content: string;
}

export interface LocalFinancialRagHit extends LocalFinancialRagChunk {
  score: number;
}

function normalize(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function tokenize(text: string): string[] {
  return normalize(text)
    .split(/[^a-z0-9_]+/)
    .filter((t) => t.length >= 2);
}

function trigrams(text: string): Set<string> {
  const clean = normalize(text).replace(/[^a-z0-9]/g, "");
  const out = new Set<string>();
  for (let i = 0; i <= clean.length - 3; i += 1) {
    out.add(clean.slice(i, i + 3));
  }
  return out;
}

/**
 * Build a zero-dependency local Financial RAG corpus from SQLite vault records.
 * Strictly replaces BRL values with `[PRIVACY_VEILED]` when `privacyVeil` is active.
 */
export function buildLocalFinancialRagCorpus(params: {
  entries: CashflowEntry[];
  holdings: PortfolioHolding[];
  trades?: TradeRecord[];
  marketCatalog?: B3AssetSnapshot[];
  privacyVeil?: boolean;
}): LocalFinancialRagChunk[] {
  const mask = (v: number) => (params.privacyVeil ? "[PRIVACY_VEILED]" : `R$ ${v.toFixed(2)}`);
  const chunks: LocalFinancialRagChunk[] = [];

  for (const h of params.holdings) {
    const val = h.quantity * h.current_price_brl;
    chunks.push({
      id: `hold-${h.ticker}`,
      source: "portfolio",
      citation: `[Portfolio ${h.ticker}]`,
      content: `${h.ticker} (${h.asset_class}, ${h.sector || "B3"}): qty ${params.privacyVeil ? "[PRIVACY_VEILED]" : h.quantity}, avg ${mask(h.avg_cost_brl)}, current ${mask(h.current_price_brl)}, position ${mask(val)}.`,
    });
  }

  for (const a of params.marketCatalog ?? []) {
    chunks.push({
      id: `mkt-${a.ticker}`,
      source: "market_cache",
      citation: `[Market ${a.ticker} ${a.last_cvm_filing_version}]`,
      content: `${a.ticker} (${a.company_name}, ${a.sector}): close R$ ${a.close_price_brl.toFixed(2)}, 12m ${a.price_change_12m_pct}%, DY ${a.multiples?.dy_12m_pct ?? 0}%, P/L ${a.multiples?.p_l ?? "N/A"}, score ${a.deterministic_score}/100.`,
    });
  }

  const byCat = new Map<string, { total: number; count: number; sample: string }>();
  for (const e of params.entries) {
    const key = `${e.entry_type}:${e.category}`;
    const cur = byCat.get(key) ?? { total: 0, count: 0, sample: e.description };
    cur.total += e.amount_brl;
    cur.count += 1;
    byCat.set(key, cur);
  }
  for (const [key, agg] of byCat.entries()) {
    const [kind, category] = key.split(":");
    chunks.push({
      id: `cat-${key}`,
      source: "cashflow",
      citation: `[Cashflow ${category}]`,
      content: `${kind} category ${category}: ${agg.count} entries totaling ${mask(agg.total)} (e.g., ${agg.sample}).`,
    });
  }

  for (const t of (params.trades ?? []).slice(0, 20)) {
    chunks.push({
      id: `tr-${t.id}`,
      source: "trades",
      citation: `[Trade ${t.ticker} ${t.executed_on}]`,
      content: `${t.side} ${t.ticker} (${t.trade_mode}) on ${t.executed_on}: qty ${params.privacyVeil ? "[PRIVACY_VEILED]" : t.quantity} at ${mask(t.unit_price_brl)}.`,
    });
  }

  return chunks;
}

export function retrieveLocalFinancialChunks(
  query: string,
  corpus: LocalFinancialRagChunk[],
  topK = 4
): LocalFinancialRagHit[] {
  if (!query.trim() || corpus.length === 0) return [];
  const qTokens = tokenize(query);
  const qTri = trigrams(query);

  const df = new Map<string, number>();
  const docTokens = corpus.map((c) => {
    const toks = tokenize(`${c.citation} ${c.content}`);
    const uniq = new Set(toks);
    for (const t of uniq) df.set(t, (df.get(t) ?? 0) + 1);
    return toks;
  });
  const avgLen = docTokens.reduce((s, d) => s + d.length, 0) / Math.max(1, corpus.length);

  const scored: LocalFinancialRagHit[] = corpus.map((chunk, idx) => {
    const toks = docTokens[idx]!;
    const tf = new Map<string, number>();
    for (const t of toks) tf.set(t, (tf.get(t) ?? 0) + 1);

    let bm25 = 0;
    for (const qt of qTokens) {
      const f = tf.get(qt) ?? 0;
      if (f === 0) continue;
      const docFreq = df.get(qt) ?? 0;
      const idf = Math.log(1 + (corpus.length - docFreq + 0.5) / (docFreq + 0.5));
      bm25 += idf * ((f * 2.2) / (f + 1.2 * (0.25 + (0.75 * toks.length) / Math.max(1, avgLen))));
    }

    const dTri = trigrams(`${chunk.citation} ${chunk.content}`);
    let inter = 0;
    for (const g of qTri) if (dTri.has(g)) inter += 1;
    const jaccard = qTri.size > 0 ? inter / (qTri.size + dTri.size - inter || 1) : 0;

    return { ...chunk, score: Number((bm25 + jaccard * 2.5).toFixed(4)) };
  });

  return scored
    .filter((h) => h.score > 0.05)
    .sort((a, b) => b.score - a.score)
    .slice(0, topK);
}
