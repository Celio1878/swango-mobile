import { round } from "./math";
import type { DecisionEntry, ReviewerVerdict, TradeProposal } from "./types";

export interface DecisionAlphaItem {
  id: string;
  title: string;
  ticker: string;
  action_taken: "TAKEN" | "WAITED" | "SKIPPED";
  reference_price_brl: number;
  current_price_brl: number;
  price_change_pct: number;
  effective_alpha_pct: number;
  effective_alpha_brl: number;
  decision_was_good: boolean;
  aligned_with_review: boolean;
  reviewer_consensus?: ReviewerVerdict;
  decided_at: string;
}

export interface DecisionAlphaSummary {
  items: DecisionAlphaItem[];
  total_tracked: number;
  owner_hit_rate_pct: number;
  reviewer_hit_rate_pct: number | null;
  taken_avg_return_pct: number;
  skipped_avoided_loss_brl: number;
  cumulative_alpha_brl: number;
}

export function computeDecisionAlpha(params: {
  decisions: DecisionEntry[];
  proposals?: TradeProposal[];
  currentPrices: Record<string, number>;
}): DecisionAlphaSummary {
  const prices: Record<string, number> = {};
  for (const [k, v] of Object.entries(params.currentPrices)) {
    if (v > 0) prices[k.trim().toUpperCase()] = v;
  }

  const records: Array<{
    id: string;
    title: string;
    ticker: string;
    action_taken: "TAKEN" | "WAITED" | "SKIPPED";
    reference_price_brl: number;
    reference_amount_brl: number;
    aligned_with_review: boolean;
    reviewer_consensus?: ReviewerVerdict;
    decided_at: string;
  }> = [];

  for (const dec of params.decisions) {
    if (!dec.ticker) continue;
    const ticker = dec.ticker.trim().toUpperCase();
    const refPrice =
      dec.reference_price_brl && dec.reference_price_brl > 0
        ? dec.reference_price_brl
        : prices[ticker] ?? 0;
    if (refPrice <= 0) continue;
    const actionTaken: "TAKEN" | "WAITED" | "SKIPPED" =
      dec.personal_decision === "APPROVE_BUY" || dec.personal_decision === "FOLLOW_TRADE"
        ? "TAKEN"
        : dec.personal_decision === "WAIT_SURPLUS"
          ? "WAITED"
          : "SKIPPED";
    records.push({
      id: dec.id,
      title: dec.title,
      ticker,
      action_taken: actionTaken,
      reference_price_brl: refPrice,
      reference_amount_brl: dec.amount_brl,
      aligned_with_review: dec.aligned_with_review,
      reviewer_consensus: dec.reviewer_consensus,
      decided_at: dec.created_at,
    });
  }

  for (const prop of params.proposals ?? []) {
    if (!prop.ticker || !prop.entry_price_brl || prop.entry_price_brl <= 0) continue;
    if (prop.status !== "executed" && prop.status !== "skipped" && prop.status !== "rejected") continue;
    const approves = prop.votes.filter((v) => v.verdict === "APPROVE").length;
    const rejects = prop.votes.filter((v) => v.verdict === "REJECT").length;
    const cautions = prop.votes.filter((v) => v.verdict === "CAUTION").length;
    const consensus: ReviewerVerdict | undefined =
      prop.votes.length === 0
        ? undefined
        : approves > rejects && approves >= cautions
          ? "APPROVE"
          : rejects >= approves
            ? "REJECT"
            : "CAUTION";
    records.push({
      id: `prop-${prop.id}`,
      title: prop.title,
      ticker: prop.ticker.trim().toUpperCase(),
      action_taken: prop.status === "executed" ? "TAKEN" : "SKIPPED",
      reference_price_brl: prop.entry_price_brl,
      reference_amount_brl: prop.proposed_amount_brl,
      aligned_with_review: consensus
        ? prop.status === "executed"
          ? consensus === "APPROVE"
          : consensus !== "APPROVE"
        : true,
      reviewer_consensus: consensus,
      decided_at: prop.created_at,
    });
  }

  const items: DecisionAlphaItem[] = [];
  let ownerHits = 0;
  let revEval = 0;
  let revHits = 0;
  const takenRets: number[] = [];
  let skippedAvoided = 0;
  let cumulativeAlpha = 0;

  for (const rec of records) {
    const curPrice = prices[rec.ticker] ?? rec.reference_price_brl;
    const pctChange = round(
      ((curPrice - rec.reference_price_brl) / rec.reference_price_brl) * 100,
      2
    );
    const rawBrl = round((rec.reference_amount_brl * pctChange) / 100, 2);

    let effPct: number;
    let effBrl: number;
    let good: boolean;
    if (rec.action_taken === "TAKEN") {
      effPct = pctChange;
      effBrl = rawBrl;
      good = pctChange >= 0;
      takenRets.push(pctChange);
    } else {
      effPct = round(-pctChange, 2);
      effBrl = round(-rawBrl, 2);
      good = pctChange <= 0;
      if (pctChange < 0) skippedAvoided += Math.abs(rawBrl);
    }

    if (good) ownerHits += 1;
    cumulativeAlpha += effBrl;

    if (rec.reviewer_consensus) {
      revEval += 1;
      const revOk =
        (rec.reviewer_consensus === "APPROVE" && pctChange >= 0) ||
        (rec.reviewer_consensus !== "APPROVE" && pctChange <= 0);
      if (revOk) revHits += 1;
    }

    items.push({
      id: rec.id,
      title: rec.title,
      ticker: rec.ticker,
      action_taken: rec.action_taken,
      reference_price_brl: round(rec.reference_price_brl, 4),
      current_price_brl: round(curPrice, 4),
      price_change_pct: pctChange,
      effective_alpha_pct: effPct,
      effective_alpha_brl: effBrl,
      decision_was_good: good,
      aligned_with_review: rec.aligned_with_review,
      reviewer_consensus: rec.reviewer_consensus,
      decided_at: rec.decided_at,
    });
  }

  const total = items.length;
  return {
    items,
    total_tracked: total,
    owner_hit_rate_pct: total > 0 ? round((ownerHits / total) * 100, 1) : 0,
    reviewer_hit_rate_pct: revEval > 0 ? round((revHits / revEval) * 100, 1) : null,
    taken_avg_return_pct:
      takenRets.length > 0
        ? round(takenRets.reduce((s, v) => s + v, 0) / takenRets.length, 2)
        : 0,
    skipped_avoided_loss_brl: round(skippedAvoided, 2),
    cumulative_alpha_brl: round(cumulativeAlpha, 2),
  };
}
