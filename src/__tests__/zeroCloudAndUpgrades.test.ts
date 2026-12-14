import { describe, expect, test } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import { strToU8, zipSync } from "fflate";
import { buildLocalFinancialRagCorpus, retrieveLocalFinancialChunks } from "../ai/localRag";
import { findArtifactByFilenameOrSha, recommendTierForMemory } from "../ai/modelCatalog";
import { parseNlSimulationDeterministic, runOnDeviceNlSimulation } from "../ai/nlSimulator";
import { auditFinancialText } from "../ai/numericCritic";
import {
  parseSinacorPdfBuffer,
  parseXlsxFinancialBuffer,
  reconcileTradeMath,
} from "../engines/binaryParsers";
import { getSwanGoTierLimits } from "../engines/freemium";
import { parseScannedQrOrBarcode } from "../engines/parsers";
import {
  buildSignedCounterReviewPackage,
  decodeStatelessShareFragment,
  encodeStatelessShareFragment,
} from "../engines/statelessShare";
import type { CashflowSummary } from "../engines/types";

describe("SwanGo Mobile v2 Zero-Cloud Local-First & On-Device AI Upgrades", () => {
  test("4-tier RAM recommendation and SHA-256 catalog lookup match PostHub Apache-2.0 parity", () => {
    expect(recommendTierForMemory(3.5 * 1024 ** 3).tier).toBe("lite");
    expect(recommendTierForMemory(6 * 1024 ** 3).tier).toBe("balanced");
    expect(recommendTierForMemory(8 * 1024 ** 3).tier).toBe("pro");
    expect(recommendTierForMemory(16 * 1024 ** 3).tier).toBe("ultra");

    const found = findArtifactByFilenameOrSha("Qwen3-4B-Q4_K_M.gguf");
    expect(found?.id).toBe("llm-qwen3-4b-q4km");
    expect(found?.license).toBe("Apache-2.0");
  });

  test("all features unlocked free without RevenueCat or quotas", () => {
    const limits = getSwanGoTierLimits("free");
    expect(limits.dailyAiCopilotTurns).toBeGreaterThanOrEqual(9999);
    expect(limits.visionReceiptOcr).toBe(true);
    expect(limits.monteCarloDeepLab).toBe(true);
    expect(limits.fullCorrelationMatrix).toBe(true);
    expect(limits.multiScenarioStressAndDca).toBe(true);
  });

  test("local BM25+3-gram RAG retrieves citations and strictly enforces Privacy Veil", () => {
    const corpus = buildLocalFinancialRagCorpus({
      entries: [
        {
          id: "e1",
          entry_type: "expense",
          category: "Moradia",
          description: "Aluguel apartamento",
          amount_brl: 3200,
          is_essential: true,
          competence_month: "2026-12",
          occurred_on: "2026-12-05",
          source_type: "manual",
          verification_status: "verified",
        },
      ],
      holdings: [
        {
          ticker: "WEGE3",
          asset_class: "STOCK",
          sector: "Bens Industriais",
          quantity: 100,
          avg_cost_brl: 45,
          current_price_brl: 54.2,
        },
      ],
      privacyVeil: true,
    });
    const hits = retrieveLocalFinancialChunks("WEGE3 aluguel moradia", corpus, 3);
    expect(hits.length).toBeGreaterThan(0);
    expect(hits.some((h) => h.content.includes("[PRIVACY_VEILED]"))).toBe(true);
    expect(hits.some((h) => h.content.includes("3200"))).toBe(false);
  });

  test("Numeric Critic catches ungrounded numbers, CVM Res. 20 advice, and Privacy Veil leaks", () => {
    const grounding = { price: 54.2, dy: 1.6, selic: 12.25 };
    const clean = auditFinancialText(
      "WEGE3 fecha em R$ 54,20 com DY 1,6% frente à SELIC de 12,25%.",
      grounding
    );
    expect(clean.passed).toBe(true);
    expect(clean.score).toBe(100);

    const bad = auditFinancialText(
      "Você deve comprar WEGE3 agora com retorno garantido de 42,5% a R$ 99,99!",
      grounding,
      { privacyVeil: true }
    );
    expect(bad.passed).toBe(false);
    expect(bad.violations.some((v) => v.code === "cvm_res20_violation")).toBe(true);
    expect(bad.violations.some((v) => v.code === "privacy_veil_leak")).toBe(true);
  });

  test("NL-to-Deterministic What-If simulation produces grounded Monte Carlo curves and respects Privacy Veil", async () => {
    const parsed = parseNlSimulationDeterministic("Posso parcelar R$ 6.000 em 12x se a SELIC subir 1%?");
    expect(parsed.amountBrl).toBe(6000);
    expect(parsed.installmentsCount).toBe(12);
    expect(parsed.selicDeltaPct).toBe(1);

    const cf: CashflowSummary = {
      monthly_income_brl: 14000,
      monthly_essential_expenses_brl: 5500,
      monthly_lifestyle_expenses_brl: 2500,
      monthly_investable_surplus_brl: 6000,
      liquid_emergency_reserve_brl: 40000,
      emergency_fund_target_months: 6,
      has_revolving_debt: false,
      available_checking_cash_brl: 5000,
      credit_card_limit_brl: 20000,
      credit_card_used_brl: 3000,
    };
    const res = await runOnDeviceNlSimulation({
      prompt: "Posso parcelar R$ 6.000 em 12x se a SELIC subir 1%?",
      cashflow: cf,
      holdings: [],
      macro: {
        selic_annual_pct: 12.25,
        cdi_annual_pct: 12.15,
        ipca_12m_pct: 4.5,
        ptax_usd_brl: 5.5,
        tesouro_ipca_2035_real_pct: 6.5,
        ibov_12m_change_pct: 8.4,
      },
      lang: "pt",
      privacyVeil: true,
    });
    expect(res.monteCarlo.months.length).toBe(12);
    expect(res.critic.passed).toBe(true);
    expect(res.explanation).not.toContain("R$");
  });

  test("on-device .xlsx and digital .pdf SINACOR parsers + trade math reconciliation work offline", () => {
    const sharedStrings =
      "<sst><si><t>Data do Negócio</t></si><si><t>Movimentação</t></si><si><t>Código</t></si><si><t>Quantidade</t></si><si><t>Preço</t></si><si><t>14/11/2026</t></si><si><t>Compra</t></si><si><t>WEGE3</t></si><si><t>50</t></si><si><t>54,20</t></si></sst>";
    const sheet1 =
      '<worksheet><sheetData>' +
      '<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="s"><v>2</v></c><c r="D1" t="s"><v>3</v></c><c r="E1" t="s"><v>4</v></c></row>' +
      '<row r="2"><c r="A2" t="s"><v>5</v></c><c r="B2" t="s"><v>6</v></c><c r="C2" t="s"><v>7</v></c><c r="D2" t="s"><v>8</v></c><c r="E2" t="s"><v>9</v></c></row>' +
      "</sheetData></worksheet>";
    const xlsxBytes = zipSync({
      "xl/sharedStrings.xml": strToU8(sharedStrings),
      "xl/worksheets/sheet1.xml": strToU8(sheet1),
    });

    const parsedXlsx = parseXlsxFinancialBuffer(xlsxBytes, "b3");
    expect(parsedXlsx.trades.length).toBe(1);
    expect(parsedXlsx.trades[0]?.ticker).toBe("WEGE3");
    expect(parsedXlsx.trades[0]?.quantity).toBe(50);

    const fakePdf = strToU8(
      "%PDF-1.4\n(Nota de Corretagem Data pregão: 12/11/2026) Tj\n(1-BOVESPA C VISTA ITUB4 100 35,40 3540,00 D) Tj\n"
    );
    const parsedPdf = parseSinacorPdfBuffer(fakePdf);
    expect(parsedPdf.needsVisionOcr).toBe(false);
    expect(parsedPdf.trades[0]?.ticker).toBe("ITUB4");

    expect(reconcileTradeMath({ quantity: 50, unitPriceBrl: 54.2, declaredTotalBrl: 2710 }).reconciled).toBe(true);
    expect(reconcileTradeMath({ quantity: 50, unitPriceBrl: 54.2, declaredTotalBrl: 9999 }).reconciled).toBe(false);
  });

  test("stateless #v1= share links roundtrip, detect tampering, and parse via QR scanner", () => {
    const { fragment, shareUrl } = encodeStatelessShareFragment({
      workspaceName: "Cofre Mobile",
      privacyMode: "percentage_masked",
      payload: {
        monthly_income_brl: 12000,
        score: 88,
      },
    });
    expect(fragment.startsWith("v1=")).toBe(true);
    const qr = parseScannedQrOrBarcode(shareUrl);
    expect(qr.kind).toBe("swango_share");
    expect(qr.shareToken).toBe(`#${fragment}`);

    const decoded = decodeStatelessShareFragment(shareUrl);
    expect(decoded.valid).toBe(true);
    expect(decoded.snapshot?.frozen_payload.monthly_income_brl).toBe("[MASKED_BRL]");

    const review = buildSignedCounterReviewPackage({
      snapshot: decoded.snapshot!,
      reviewerName: "Revisor",
      verdict: "APPROVE",
      comment: "Orçamento saudável",
    });
    expect(review.schema_version).toBe("swango.review.v1");
    expect(review.review.signature_hash).toMatch(/^[a-f0-9]{64}$/);
  });

  test("zero cloud, OAuth, RevenueCat, or speech imports exist across swango/mobile source", () => {
    const root = path.resolve(import.meta.dir, "../..");
    const banned = [
      "@supabase/supabase-js",
      "react-native-purchases",
      "expo-apple-authentication",
      "@react-native-google-signin",
      "expo-speech",
      "/api/swango/",
    ];
    const walk = (dir: string): string[] => {
      const files: string[] = [];
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (entry.name === "node_modules" || entry.name === "__tests__") continue;
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) files.push(...walk(full));
        else if (/\.(ts|tsx)$/.test(entry.name)) files.push(full);
      }
      return files;
    };
    const allFiles = [...walk(path.join(root, "src")), ...walk(path.join(root, "app"))];
    const violations: string[] = [];
    for (const file of allFiles) {
      const text = fs.readFileSync(file, "utf8");
      for (const token of banned) {
        if (text.includes(token)) violations.push(`${path.relative(root, file)} -> ${token}`);
      }
    }
    expect(violations).toEqual([]);
  });
});
