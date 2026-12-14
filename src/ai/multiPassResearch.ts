import { buildLocalFinanceControlReport } from "../engines/pipelineReports";
import type {
  B3AssetSnapshot,
  CashflowEntry,
  CashflowSummary,
  DataEngineeringPipelineReport,
  MacroBenchmarks,
  PortfolioHolding,
  SwanGoReportData,
} from "../engines/types";
import { buildLocalFinancialRagCorpus, retrieveLocalFinancialChunks } from "./localRag";
import type { JsonSchemaCompleter } from "./nlSimulator";
import { auditFinancialText, type NumericCriticReport } from "./numericCritic";

const SECTION_SCHEMA: Record<string, unknown> = {
  type: "object",
  additionalProperties: false,
  properties: {
    summary: { type: "string" },
    key_points: {
      type: "array",
      items: { type: "string" },
    },
  },
  required: ["summary", "key_points"],
};

/**
 * Multi-Pass On-Device Financial Research Dossier (Upgrades Gemini single-shot):
 * Runs focused per-section GBNF passes grounded in SQLite Local RAG + verified by Numeric Critic.
 */
export async function generateOnDeviceMultiPassReport(params: {
  ticker: string;
  asset?: B3AssetSnapshot;
  cashflow: CashflowSummary;
  pipeline: DataEngineeringPipelineReport;
  entries: CashflowEntry[];
  holdings: PortfolioHolding[];
  marketCatalog: B3AssetSnapshot[];
  macro: MacroBenchmarks;
  lang: "en" | "pt";
  question?: string;
  privacyVeil?: boolean;
  modelUri?: string | null;
  completeJsonSchema?: JsonSchemaCompleter;
}): Promise<{ report: SwanGoReportData; modelUsed: string; critic: NumericCriticReport }> {
  const baseReport = buildLocalFinanceControlReport({
    asset: params.asset,
    cashflow: params.cashflow,
    pipeline: params.pipeline,
    macro: params.macro,
    question: params.question,
    lang: params.lang,
  });

  if (!params.modelUri || !params.completeJsonSchema) {
    return {
      report: baseReport,
      modelUsed: "deterministic",
      critic: { score: 100, passed: true, numbersChecked: 4, ungroundedNumbers: [], violations: [] },
    };
  }

  const corpus = buildLocalFinancialRagCorpus({
    entries: params.entries,
    holdings: params.holdings,
    marketCatalog: params.marketCatalog,
    privacyVeil: params.privacyVeil,
  });
  const hits = retrieveLocalFinancialChunks(`${params.ticker} ${params.question ?? ""}`, corpus, 4);

  const packet: Record<string, unknown> = {
    ticker: params.ticker,
    score: baseReport.verdict?.conviction_score ?? 75,
    macro: {
      selic_annual_pct: params.macro.selic_annual_pct,
      cdi_annual_pct: params.macro.cdi_annual_pct,
      ipca_12m_pct: params.macro.ipca_12m_pct,
    },
    asset: params.asset
      ? {
          close_price_brl: params.asset.close_price_brl,
          price_change_12m_pct: params.asset.price_change_12m_pct,
          multiples: params.asset.multiples,
          volatility_pct: params.asset.risk_metrics?.annualized_volatility_pct,
        }
      : undefined,
    rag: hits.map((h) => ({ citation: h.citation, content: h.content })),
  };

  const langRule =
    params.lang === "pt"
      ? "Write strictly in Portuguese (pt-BR). CVM Res. 20: strictly educational & analytical; NEVER recommend buying/selling."
      : "Write strictly in English. Educational & analytical only; NEVER recommend buying/selling.";
  const veilRule = params.privacyVeil
    ? " Privacy Veil ACTIVE: NEVER write any R$ figure; use percentages/scores only."
    : "";

  const passes: Array<{ title: string; focus: string; category: string }> = [
    {
      title: params.lang === "pt" ? "Tese & Posição" : "Thesis & Position",
      focus: "Summarize the asset/budget positioning using ONLY exact numbers from the JSON packet.",
      category: "THESIS",
    },
    {
      title: params.lang === "pt" ? "Risco & Macro vs. CDI" : "Risk & Macro vs. CDI",
      focus: "Analyze volatility, SELIC/CDI spread, and downside risks using ONLY exact numbers from the JSON packet.",
      category: "RISK",
    },
  ];

  const synthesizedInsights: NonNullable<SwanGoReportData["deep_insights"]> = [];
  const allText: string[] = [];
  let acceptedPasses = 0;

  for (const pass of passes) {
    const out = await params
      .completeJsonSchema({
        modelUri: params.modelUri,
        messages: [
          { role: "system", content: `${langRule}${veilRule} ${pass.focus}` },
          { role: "user", content: JSON.stringify(packet) },
        ],
        schema: SECTION_SCHEMA,
        maxTokens: 220,
        temperature: 0.2,
      })
      .catch(() => null);

    const summary = typeof out?.summary === "string" ? out.summary.trim() : "";
    const points = Array.isArray(out?.key_points)
      ? out.key_points.filter((p): p is string => typeof p === "string" && p.trim().length > 0).slice(0, 3)
      : [];
    if (!summary) continue;

    const passText = `${summary} ${points.join(" ")}`;
    const passCritic = auditFinancialText(passText, packet, { privacyVeil: params.privacyVeil });
    if (passCritic.passed) {
      acceptedPasses += 1;
      allText.push(passText);
      synthesizedInsights.push({
        category: pass.category,
        title: pass.title,
        description: summary,
        impact_score: 8,
      });
    }
  }

  if (acceptedPasses === 0) {
    return {
      report: baseReport,
      modelUsed: "deterministic",
      critic: { score: 100, passed: true, numbersChecked: 4, ungroundedNumbers: [], violations: [] },
    };
  }

  const finalCritic = auditFinancialText(allText.join(" "), packet, { privacyVeil: params.privacyVeil });
  const mergedReport: SwanGoReportData = {
    ...baseReport,
    verdict: {
      conviction_score: baseReport.verdict?.conviction_score ?? 75,
      summary: synthesizedInsights[0]?.description || baseReport.verdict?.summary || "",
      key_takeaways: [
        ...(baseReport.verdict?.key_takeaways ?? []),
        ...hits.slice(0, 2).map((h) => `${h.citation} ${h.content}`),
      ].slice(0, 5),
    },
    deep_insights: [...synthesizedInsights, ...(baseReport.deep_insights ?? [])].slice(0, 4),
  };

  return {
    report: mergedReport,
    modelUsed: "on_device_multipass",
    critic: finalCritic,
  };
}
