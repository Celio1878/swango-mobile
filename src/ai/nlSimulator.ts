import { evaluateCanIBuy } from "../engines/canIBuy";
import { runMonteCarloRunway } from "../engines/dataScience";
import type {
  CashflowSummary,
  MacroBenchmarks,
  PortfolioHolding,
} from "../engines/types";
import { auditFinancialText, type NumericCriticReport } from "./numericCritic";

export type JsonSchemaCompleter = (params: {
  modelUri: string;
  messages: Array<{ role: "system" | "user" | "assistant"; content: string }>;
  schema: Record<string, unknown>;
  maxTokens?: number;
  temperature?: number;
}) => Promise<Record<string, unknown> | null>;

export interface NlSimulationParams {
  itemName: string;
  amountBrl: number;
  installmentsCount: number;
  cashDiscountPct: number;
  selicDeltaPct: number;
  incomeShockPct: number;
  horizonMonths: number;
}

export const NL_SIMULATION_SCHEMA: Record<string, unknown> = {
  type: "object",
  additionalProperties: false,
  properties: {
    itemName: { type: "string" },
    amountBrl: { type: "number" },
    installmentsCount: { type: "integer" },
    cashDiscountPct: { type: "number" },
    selicDeltaPct: { type: "number" },
    incomeShockPct: { type: "number" },
    horizonMonths: { type: "integer" },
  },
  required: [
    "itemName",
    "amountBrl",
    "installmentsCount",
    "cashDiscountPct",
    "selicDeltaPct",
    "incomeShockPct",
    "horizonMonths",
  ],
};

export function parseNlSimulationDeterministic(prompt: string): NlSimulationParams {
  const text = prompt.trim();
  const amountM = text.match(/R\$\s*([\d.,]+)|(\d{3,6}(?:[.,]\d{2})?)/i);
  let amount = 2500;
  if (amountM) {
    const raw = (amountM[1] || amountM[2] || "").replace(/\./g, "").replace(",", ".");
    const parsed = Number.parseFloat(raw);
    if (Number.isFinite(parsed) && parsed > 0) amount = parsed;
  }

  const instM = text.match(/(\d{1,2})\s*(?:x|vezes|parcelas?)/i);
  const installmentsCount = instM ? Math.max(1, Math.min(24, Number.parseInt(instM[1]!, 10))) : 1;

  const discM = text.match(/(\d{1,2}(?:[.,]\d+)?)\s*%\s*(?:de\s+)?(?:desconto|discount|off)/i);
  const cashDiscountPct = discM ? Math.min(40, Number.parseFloat(discM[1]!.replace(",", "."))) : 0;

  const selicM = text.match(/selic\s*(?:subir|aumentar|cair|rise|drop|\+|-)?\s*([+-]?\d+(?:[.,]\d+)?)\s*%/i);
  let selicDeltaPct = 0;
  if (selicM) {
    const mag = Number.parseFloat(selicM[1]!.replace(",", "."));
    selicDeltaPct = /cair|drop|reduz/i.test(selicM[0]) ? -Math.abs(mag) : mag;
  }

  const shockM = text.match(/(?:renda|sal[aá]rio|income)\s*(?:cair|drop|subir|rise)\s*(\d{1,2})\s*%/i);
  let incomeShockPct = 0;
  if (shockM) {
    const mag = Number.parseFloat(shockM[1]!);
    incomeShockPct = /cair|drop/i.test(shockM[0]) ? -Math.abs(mag) : Math.abs(mag);
  }

  const horizonM = text.match(/(\d{1,2})\s*(?:meses|months)/i);
  const horizonMonths = horizonM ? Math.max(6, Math.min(60, Number.parseInt(horizonM[1]!, 10))) : 12;

  return {
    itemName: text.slice(0, 48) || "Simulated Purchase",
    amountBrl: amount,
    installmentsCount,
    cashDiscountPct,
    selicDeltaPct,
    incomeShockPct,
    horizonMonths,
  };
}

export async function runOnDeviceNlSimulation(params: {
  prompt: string;
  cashflow: CashflowSummary;
  holdings: PortfolioHolding[];
  macro: MacroBenchmarks;
  lang: "en" | "pt";
  privacyVeil?: boolean;
  modelUri?: string | null;
  completeJsonSchema?: JsonSchemaCompleter;
}) {
  let simParams = parseNlSimulationDeterministic(params.prompt);
  let modelUsed = "deterministic";

  if (params.modelUri && params.completeJsonSchema) {
    const extracted = await params
      .completeJsonSchema({
        modelUri: params.modelUri,
        messages: [
          {
            role: "system",
            content:
              "Extract financial simulation parameters strictly matching the JSON schema. Use 0 for absent shocks and 12 for default horizonMonths.",
          },
          { role: "user", content: params.prompt },
        ],
        schema: NL_SIMULATION_SCHEMA,
        maxTokens: 160,
        temperature: 0.1,
      })
      .catch(() => null);

    if (extracted && typeof extracted.amountBrl === "number" && extracted.amountBrl > 0) {
      simParams = {
        itemName:
          typeof extracted.itemName === "string" && extracted.itemName.trim()
            ? extracted.itemName.trim().slice(0, 48)
            : simParams.itemName,
        amountBrl: extracted.amountBrl,
        installmentsCount: Math.max(
          1,
          Math.min(24, Number(extracted.installmentsCount) || simParams.installmentsCount)
        ),
        cashDiscountPct: Math.max(0, Math.min(50, Number(extracted.cashDiscountPct) || 0)),
        selicDeltaPct: Math.max(-8, Math.min(8, Number(extracted.selicDeltaPct) || 0)),
        incomeShockPct: Math.max(-60, Math.min(60, Number(extracted.incomeShockPct) || 0)),
        horizonMonths: Math.max(6, Math.min(60, Number(extracted.horizonMonths) || 12)),
      };
      modelUsed = "on_device_gbnf";
    }
  }

  const adjustedCdi = Math.max(0, (params.macro.cdi_annual_pct || 11.15) + simParams.selicDeltaPct);
  const canIBuy = evaluateCanIBuy({
    purchaseType: "consumer_good",
    itemName: simParams.itemName,
    paymentMethod: simParams.installmentsCount > 1 ? "credit_installments" : "cash_pix",
    installmentsCount: simParams.installmentsCount,
    cashDiscountPct: simParams.cashDiscountPct,
    creditInterestMonthlyPct: 0,
    proposedAmountBrl: simParams.amountBrl,
    cashflow: params.cashflow,
    holdings: params.holdings,
    cdiAnnualPct: adjustedCdi,
    lang: params.lang,
  });

  const monteCarlo = runMonteCarloRunway({
    cashflow: params.cashflow,
    goals: [],
    cdiAnnualPct: adjustedCdi,
    incomeShockPct: simParams.incomeShockPct,
    oneTimePurchaseBrl: simParams.installmentsCount === 1 ? simParams.amountBrl : 0,
    monthlySavingsBoostBrl:
      simParams.installmentsCount > 1
        ? -(simParams.amountBrl / simParams.installmentsCount)
        : 0,
    pathsCount: 500,
  });

  const isPt = params.lang === "pt";
  const headline = isPt
    ? `Simulação What-If (${canIBuy.verdict} · ${canIBuy.total_buy_score}/100)`
    : `What-If Simulation (${canIBuy.verdict} · ${canIBuy.total_buy_score}/100)`;

  const explanation = params.privacyVeil
    ? isPt
      ? `Comprometimento de renda após compra: ${canIBuy.income_commitment_after_pct}%. Uso de crédito: ${canIBuy.credit_utilization_after_pct}%. Sobrevivência em ${simParams.horizonMonths} meses: ${monteCarlo.reserveSurvivalProbPct}% (CDI ajustado ${adjustedCdi.toFixed(2)}%).`
      : `Post-purchase income commitment: ${canIBuy.income_commitment_after_pct}%. Credit usage: ${canIBuy.credit_utilization_after_pct}%. ${simParams.horizonMonths}-month survival odds: ${monteCarlo.reserveSurvivalProbPct}% (adjusted CDI ${adjustedCdi.toFixed(2)}%).`
    : isPt
      ? `${canIBuy.payment_math.explanation} Saldo mediano (P50) em 12 meses: R$ ${monteCarlo.p50EndingCashBrl.toFixed(2)} (sobrevivência ${monteCarlo.reserveSurvivalProbPct}%).`
      : `${canIBuy.payment_math.explanation} Median ending balance (P50) at 12m: R$ ${monteCarlo.p50EndingCashBrl.toFixed(2)} (${monteCarlo.reserveSurvivalProbPct}% survival).`;

  const critic: NumericCriticReport = auditFinancialText(
    `${headline} ${explanation}`,
    {
      simParams,
      adjustedCdi,
      canIBuy,
      monteCarlo,
    },
    { privacyVeil: params.privacyVeil }
  );

  return {
    params: simParams,
    canIBuy,
    monteCarlo,
    headline,
    explanation,
    modelUsed,
    critic,
  };
}
