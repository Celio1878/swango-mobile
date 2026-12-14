import type {
  FiveFactorHealthScore,
  MoneyLeaksAndPlaybookData,
} from "../engines/dataScience";
import type {
  CashflowEntry,
  CashflowSummary,
  CreditCardCycleSummary,
  EnvelopeEvaluation,
  MacroBenchmarks,
  PortfolioHolding,
  ReceiptExtractionResult,
} from "../engines/types";

export interface FinancialGroundingPacket {
  privacyVeiled: boolean;
  monthlyIncomeBrl: number | string;
  monthlyEssentialsBrl: number | string;
  monthlyLifestyleBrl: number | string;
  monthlySurplusBrl: number | string;
  freeCheckingBrl: number | string;
  emergencyReserveBrl: number | string;
  cardUsedBrl: number | string;
  cardLimitBrl: number | string;
  portfolioValueBrl: number | string;
  healthScoreOverall: number;
  healthFactors: {
    liquidity: number;
    velocity: number;
    leverage: number;
    momentum: number;
    diversification: number;
  };
  selicPct: number;
  cdiPct: number;
  cardCyclesSummary: Array<{ name: string; bestBuyDay: number; daysToDue: number; utilizationPct: number }>;
  envelopesAtRisk: Array<{ category: string; spentPct: number; status: string }>;
  topLeaks: Array<{ title: string; detail: string; impact: number | string }>;
  recentCategoriesTop3: Array<{ category: string; count: number }>;
}

export function buildFinancialGroundingPacket(params: {
  privacyVeiled: boolean;
  cashflow: CashflowSummary;
  entries: CashflowEntry[];
  holdings: PortfolioHolding[];
  cardCycles: CreditCardCycleSummary[];
  envelopeEvals: EnvelopeEvaluation[];
  health: FiveFactorHealthScore;
  leaks: MoneyLeaksAndPlaybookData;
  macro: MacroBenchmarks;
}): FinancialGroundingPacket {
  const { privacyVeiled, cashflow, entries, holdings, cardCycles, envelopeEvals, health, leaks, macro } =
    params;

  const maskVal = (n: number): number | string =>
    privacyVeiled ? "[PRIVACY_VEILED]" : Math.round(n * 100) / 100;

  const portfolioSum = holdings.reduce(
    (s, h) => s + Math.max(0, h.quantity * h.current_price_brl),
    0
  );

  const catCounts = new Map<string, number>();
  for (const e of entries) {
    if (e.entry_type === "expense") {
      catCounts.set(e.category, (catCounts.get(e.category) ?? 0) + 1);
    }
  }
  const recentCategoriesTop3 = Array.from(catCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([category, count]) => ({ category, count }));

  return {
    privacyVeiled,
    monthlyIncomeBrl: maskVal(cashflow.monthly_income_brl),
    monthlyEssentialsBrl: maskVal(cashflow.monthly_essential_expenses_brl),
    monthlyLifestyleBrl: maskVal(cashflow.monthly_lifestyle_expenses_brl),
    monthlySurplusBrl: maskVal(cashflow.monthly_investable_surplus_brl),
    freeCheckingBrl: maskVal(cashflow.available_checking_cash_brl ?? 0),
    emergencyReserveBrl: maskVal(cashflow.liquid_emergency_reserve_brl),
    cardUsedBrl: maskVal(cashflow.credit_card_used_brl ?? 0),
    cardLimitBrl: maskVal(cashflow.credit_card_limit_brl ?? 0),
    portfolioValueBrl: maskVal(portfolioSum),
    healthScoreOverall: health.overallScore,
    healthFactors: {
      liquidity: health.liquidity,
      velocity: health.velocity,
      leverage: health.leverage,
      momentum: health.momentum,
      diversification: health.diversification,
    },
    selicPct: macro.selic_annual_pct,
    cdiPct: macro.cdi_annual_pct,
    cardCyclesSummary: cardCycles.map((c) => ({
      name: c.account_name,
      bestBuyDay: c.best_purchase_day,
      daysToDue: c.days_until_due,
      utilizationPct: c.utilization_pct,
    })),
    envelopesAtRisk: envelopeEvals
      .filter((e) => e.status !== "ON_TRACK")
      .map((e) => ({
        category: e.envelope.category,
        spentPct: e.spent_pct,
        status: e.status,
      })),
    topLeaks: leaks.topLeaks.slice(0, 3).map((l) => ({
      title: l.title,
      detail: l.detail,
      impact: maskVal(l.monthlyImpactBrl),
    })),
    recentCategoriesTop3,
  };
}

export function buildCopilotSystemPrompt(
  grounding: FinancialGroundingPacket,
  lang: "en" | "pt"
): string {
  const telemetryJson = JSON.stringify(grounding);
  if (lang === "pt") {
    return (
      "Você é o SwanGo AI CFO, um analista financeiro quantitativo local. " +
      "Responda em português brasileiro claro, direto e objetivo (máx 4 frases curtas ou 3 tópicos). " +
      "Baseie-se EXCLUSIVAMENTE nos dados reais do JSON abaixo. Nunca invente saldos, ativos ou transações. " +
      "Se `privacyVeiled` for true, NÃO mencione valores absolutos em R$ e trabalhe apenas com percentuais e scores.\n\n" +
      `TELEMETRIA REAL DO USUÁRIO:\n${telemetryJson}`
    );
  }
  return (
    "You are SwanGo AI CFO, an on-device quantitative personal finance analyst. " +
    "Reply concisely in clear English (max 4 short sentences or 3 bullet points). " +
    "Ground EVERY answer strictly in the real JSON telemetry below. Never fabricate balances or assets. " +
    "If `privacyVeiled` is true, do NOT state raw BRL amounts—reason using scores and percentages only.\n\n" +
    `USER REAL TELEMETRY:\n${telemetryJson}`
  );
}

export function buildReceiptVisionPrompt(lang: "en" | "pt"): string {
  return (
    "Extract expense receipt / invoice details into strict JSON with exact keys: " +
    '{"merchant": string, "amount_brl": number, "date_iso": "YYYY-MM-DD", ' +
    '"category": "Moradia"|"Alimentação"|"Transporte"|"Saúde"|"Assinaturas"|"Lazer"|"Educação"|"Outros", ' +
    '"is_essential": boolean, "installments": number}. ' +
    (lang === "pt"
      ? "Se não encontrar data exata, use a data de hoje. Responda SOMENTE o JSON válido."
      : "Use today's YYYY-MM-DD if date is unreadable. Return ONLY valid JSON.")
  );
}

export function parseReceiptExtractionJson(
  rawText: string,
  provider: string
): ReceiptExtractionResult {
  const cleaned = rawText
    .replace(/<think>[\s\S]*?<\/think>/gi, "")
    .replace(/```json|```/gi, "")
    .trim();

  const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
  const todayIso = new Date().toISOString().slice(0, 10);
  let parsed: Record<string, unknown> = {};
  if (jsonMatch) {
    try {
      parsed = JSON.parse(jsonMatch[0]) as Record<string, unknown>;
    } catch {
      parsed = {};
    }
  }

  const rawAmt = parsed.amount_brl;
  const amount =
    typeof rawAmt === "number" && Number.isFinite(rawAmt) && rawAmt > 0
      ? Math.round(rawAmt * 100) / 100
      : typeof rawAmt === "string"
        ? Math.max(0, Number.parseFloat(rawAmt.replace(/[^\d.,]/g, "").replace(",", ".")) || 0)
        : 0;

  const merchant =
    typeof parsed.merchant === "string" && parsed.merchant.trim()
      ? parsed.merchant.trim()
      : "Estabelecimento";

  const dateIso =
    typeof parsed.date_iso === "string" && /^\d{4}-\d{2}-\d{2}$/.test(parsed.date_iso)
      ? parsed.date_iso
      : todayIso;

  const category =
    typeof parsed.category === "string" && parsed.category.trim()
      ? parsed.category.trim()
      : "Alimentação";

  const installments =
    typeof parsed.installments === "number" && parsed.installments >= 1 && parsed.installments <= 24
      ? Math.round(parsed.installments)
      : 1;

  return {
    merchant,
    amount_brl: amount,
    date_iso: dateIso,
    category,
    is_essential: Boolean(parsed.is_essential),
    installments,
    confidence: amount > 0 ? 0.86 : 0.4,
    raw_text: cleaned,
    provider,
  };
}

/**
 * Instant 0 MB Statistical/Rule Copilot — zero LLM weights needed, 0 ms latency.
 */
export function synthesizeStatisticalCopilotReply(
  question: string,
  grounding: FinancialGroundingPacket,
  leaks: MoneyLeaksAndPlaybookData,
  lang: "en" | "pt"
): string {
  const q = question.toLowerCase();
  const isPt = lang === "pt";
  const fmt = (v: number | string) => (typeof v === "string" ? v : `R$ ${v.toFixed(2)}`);

  if (q.includes("leak") || q.includes("vazamento") || q.includes("gastando") || q.includes("economiz") || q.includes("cortar")) {
    if (leaks.topLeaks.length === 0) {
      return isPt
        ? `Seu score de saúde financeira é ${grounding.healthScoreOverall}/100 e não há vazamentos relevantes detectados agora. Continue registrando lançamentos para manter a auditoria contínua.`
        : `Your financial health score is ${grounding.healthScoreOverall}/100 with zero major spending leaks detected right now.`;
    }
    const items = leaks.topLeaks
      .slice(0, 3)
      .map((l) => `• ${l.title}: ${l.detail} (${fmt(l.monthlyImpactBrl)}/m)`)
      .join("\n");
    return isPt
      ? `Principais vazamentos detectados no cofre (potencial +${fmt(leaks.totalRecoverableMonthlyBrl)}/mês):\n${items}`
      : `Top detected money leaks (${fmt(leaks.totalRecoverableMonthlyBrl)}/mo recoverable):\n${items}`;
  }

  if (q.includes("cart") || q.includes("card") || q.includes("fatura") || q.includes("credit")) {
    if (grounding.cardCyclesSummary.length === 0) {
      return isPt
        ? `Nenhum cartão cadastrado ainda. Adicione seu cartão em Control → Contas para calcular fechamento, uso e Melhor Dia de Compra.`
        : `No credit card accounts registered yet. Add one under Control → Accounts to compute closing cycles and Best Purchase Day.`;
    }
    const lines = grounding.cardCyclesSummary
      .map((c) =>
        isPt
          ? `• ${c.name}: uso ${c.utilizationPct}% · vence em ${c.daysToDue}d · Melhor Dia: ${c.bestBuyDay}`
          : `• ${c.name}: ${c.utilizationPct}% used · due in ${c.daysToDue}d · Best Buy Day: ${c.bestBuyDay}`
      )
      .join("\n");
    return lines;
  }

  if (q.includes("meta") || q.includes("goal") || q.includes("reserv") || q.includes("cdi") || q.includes("monte carlo")) {
    return isPt
      ? `Liquidez ${grounding.healthFactors.liquidity}/100 · Reserva atual ${fmt(grounding.emergencyReserveBrl)} · Sobra mensal ${fmt(grounding.monthlySurplusBrl)} (CDI ${grounding.cdiPct || 11.15}% a.a.). Abra Análises → Previsão para simular metas.`
      : `Liquidity score ${grounding.healthFactors.liquidity}/100 · Reserve ${fmt(grounding.emergencyReserveBrl)} · Monthly surplus ${fmt(grounding.monthlySurplusBrl)} (CDI ${grounding.cdiPct || 11.15}%). Open Insights → Forecast to simulate goal odds.`;
  }

  return isPt
    ? `Resumo SwanGo (${grounding.healthScoreOverall}/100):\n• Caixa livre: ${fmt(grounding.freeCheckingBrl)} | Reserva: ${fmt(grounding.emergencyReserveBrl)}\n• Sobra mensal: ${fmt(grounding.monthlySurplusBrl)} | Patrimônio investido: ${fmt(grounding.portfolioValueBrl)}\n• Orçamentos no limite: ${grounding.envelopesAtRisk.length} | Top ação: ${leaks.topPlaybookActions[0]?.title || "Manter ritmo atual"}`
    : `SwanGo Summary (${grounding.healthScoreOverall}/100):\n• Free Cash: ${fmt(grounding.freeCheckingBrl)} | Reserve: ${fmt(grounding.emergencyReserveBrl)}\n• Monthly Surplus: ${fmt(grounding.monthlySurplusBrl)} | Portfolio: ${fmt(grounding.portfolioValueBrl)}\n• Budgets on watch: ${grounding.envelopesAtRisk.length} | Top action: ${leaks.topPlaybookActions[0]?.title || "Maintain current cadence"}`;
}
