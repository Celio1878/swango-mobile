import { describe, expect, test } from "bun:test";
import {
  buildCopilotSystemPrompt,
  buildFinancialGroundingPacket,
  parseReceiptExtractionJson,
  synthesizeStatisticalCopilotReply,
} from "../ai/financeCopilotPure";
import { AI_MODEL_CATALOG, formatBytesCompact, listPrimaryCatalogModels } from "../ai/modelCatalog";
import { detectMoneyLeaksAndPlaybook } from "../engines/dataScience";
import type { CashflowSummary } from "../engines/types";

describe("local AI catalog & Copilot grounding", () => {
  test("all catalog Hugging Face artifacts have valid Apache-2.0 metadata & 64-hex SHA-256", () => {
    const primary = listPrimaryCatalogModels();
    expect(primary.length).toBe(5);

    for (const spec of Object.values(AI_MODEL_CATALOG)) {
      expect(spec.license).toBe("Apache-2.0");
      expect(spec.sha256).toMatch(/^[a-f0-9]{64}$/);
      expect(spec.url.startsWith("https://huggingface.co/")).toBe(true);
      expect(spec.sizeBytes).toBeGreaterThan(1_000_000);
    }
    expect(formatBytesCompact(1834426016)).toContain("GB");
  });

  test("buildFinancialGroundingPacket masks BRL amounts strictly when Privacy Veil is active", () => {
    const cf: CashflowSummary = {
      monthly_income_brl: 9000,
      monthly_essential_expenses_brl: 3000,
      monthly_lifestyle_expenses_brl: 1500,
      monthly_investable_surplus_brl: 4500,
      liquid_emergency_reserve_brl: 20000,
      emergency_fund_target_months: 6,
      has_revolving_debt: false,
      available_checking_cash_brl: 2500,
    };
    const leaks = detectMoneyLeaksAndPlaybook({ entries: [], bills: [], cashflow: cf, envelopes: [] });

    const veiled = buildFinancialGroundingPacket({
      privacyVeiled: true,
      cashflow: cf,
      entries: [],
      holdings: [],
      cardCycles: [],
      envelopeEvals: [],
      health: {
        liquidity: 85,
        velocity: 80,
        leverage: 90,
        momentum: 75,
        diversification: 60,
        overallScore: 80,
        netWorthSeries: [],
      },
      leaks,
      macro: {
        selic_annual_pct: 11.25,
        cdi_annual_pct: 11.15,
        ipca_12m_pct: 4.5,
        ptax_usd_brl: 5.5,
        tesouro_ipca_2035_real_pct: 6.2,
        ibov_12m_change_pct: 10,
      },
    });

    expect(veiled.monthlyIncomeBrl).toBe("[PRIVACY_VEILED]");
    expect(veiled.emergencyReserveBrl).toBe("[PRIVACY_VEILED]");
    const reply = synthesizeStatisticalCopilotReply("Onde estão meus vazamentos?", veiled, leaks, "pt");
    expect(reply).not.toContain("9000");

    const sysPrompt = buildCopilotSystemPrompt(veiled, "en");
    expect(sysPrompt).toContain("[PRIVACY_VEILED]");
  });

  test("parseReceiptExtractionJson strips thinking blocks and extracts merchant & BRL", () => {
    const raw = `<think>reasoning</think>\n\`\`\`json\n{"merchant":"Drogasil","amount_brl":89.9,"date_iso":"2026-12-06","category":"Saúde","is_essential":true,"installments":1}\n\`\`\``;
    const parsed = parseReceiptExtractionJson(raw, "SmolVLM2");
    expect(parsed.merchant).toBe("Drogasil");
    expect(parsed.amount_brl).toBe(89.9);
    expect(parsed.category).toBe("Saúde");
    expect(parsed.is_essential).toBe(true);
    expect(parsed.confidence).toBeGreaterThan(0.8);
  });
});
