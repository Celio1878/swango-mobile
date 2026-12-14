/**
 * 100% On-Device Binary Financial Document Parsers (`.xlsx` OOXML ZIP + digital `.pdf` SINACOR)
 * using `fflate` — zero Cloud Run / backend upload required.
 */

import { strFromU8, unzipSync } from "fflate";
import { parseB3CsvTrades, parseBankCsvOrOfx, parseSinacorText } from "./parsers";
import type { CashflowEntry, TradeRecord } from "./types";

function decodeXmlEntities(raw: string): string {
  return raw
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function colRefToIndex(colLetters: string): number {
  let idx = 0;
  for (let i = 0; i < colLetters.length; i += 1) {
    idx = idx * 26 + (colLetters.charCodeAt(i) - 64);
  }
  return Math.max(0, idx - 1);
}

/**
 * Extract rows from an OOXML `.xlsx` binary buffer into semicolon-delimited CSV lines.
 */
export function extractXlsxToCsvText(bytes: Uint8Array): string {
  const entries = unzipSync(bytes);
  const sharedStringsBytes = entries["xl/sharedStrings.xml"];
  const sharedStrings: string[] = [];
  if (sharedStringsBytes) {
    const xml = strFromU8(sharedStringsBytes);
    for (const m of xml.matchAll(/<si[^>]*>([\s\S]*?)<\/si>/g)) {
      const texts = Array.from(m[1]!.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)).map((t) =>
        decodeXmlEntities(t[1] ?? "")
      );
      sharedStrings.push(texts.join(""));
    }
  }

  const sheetBytes =
    entries["xl/worksheets/sheet1.xml"] ??
    Object.entries(entries).find(([k]) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(k))?.[1];
  if (!sheetBytes) return "";

  const sheetXml = strFromU8(sheetBytes);
  const csvLines: string[] = [];
  for (const rowMatch of sheetXml.matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)) {
    const cells: string[] = [];
    for (const cMatch of rowMatch[1]!.matchAll(/<c\s+([^>]*)>([\s\S]*?)<\/c>/g)) {
      const attrs = cMatch[1] ?? "";
      const body = cMatch[2] ?? "";
      const refM = /r="([A-Z]+)\d+"/i.exec(attrs);
      const colIdx = refM ? colRefToIndex(refM[1]!.toUpperCase()) : cells.length;
      const typeM = /t="([^"]+)"/.exec(attrs);
      const cellType = typeM?.[1] ?? "";

      let value = "";
      if (cellType === "s") {
        const vM = /<v[^>]*>(\d+)<\/v>/.exec(body);
        value = vM ? (sharedStrings[Number(vM[1])] ?? "") : "";
      } else if (cellType === "inlineStr") {
        const tM = /<t[^>]*>([\s\S]*?)<\/t>/.exec(body);
        value = tM ? decodeXmlEntities(tM[1] ?? "") : "";
      } else {
        const vM = /<v[^>]*>([\s\S]*?)<\/v>/.exec(body);
        value = vM ? decodeXmlEntities(vM[1] ?? "") : "";
      }

      while (cells.length < colIdx) cells.push("");
      cells[colIdx] = value.replace(/;/g, ",").replace(/[\r\n]+/g, " ").trim();
    }
    if (cells.some(Boolean)) csvLines.push(cells.join(";"));
  }
  return csvLines.join("\n");
}

export function parseXlsxFinancialBuffer(
  bytes: Uint8Array,
  mode: "b3" | "statement" = "b3"
): { trades: TradeRecord[]; entries: CashflowEntry[] } {
  const csv = extractXlsxToCsvText(bytes);
  if (!csv.trim()) return { trades: [], entries: [] };
  if (mode === "statement") {
    return { trades: [], entries: parseBankCsvOrOfx(csv) };
  }
  const trades = parseB3CsvTrades(csv);
  if (trades.length > 0) return { trades, entries: [] };
  return { trades: [], entries: parseBankCsvOrOfx(csv) };
}

/**
 * Extract digital SINACOR trade lines from a PDF binary buffer directly on-device.
 * Returns `needsVisionOcr: true` when the PDF contains scanned image pages with no digital text.
 */
export function parseSinacorPdfBuffer(bytes: Uint8Array): {
  trades: TradeRecord[];
  needsVisionOcr: boolean;
} {
  let rawLatin = "";
  for (let i = 0; i < bytes.length; i += 1) {
    rawLatin += String.fromCharCode(bytes[i]!);
  }
  const fragments: string[] = [];
  for (const m of rawLatin.matchAll(/\(([^()\\]*(?:\\.[^()\\]*)*)\)\s*Tj/g)) {
    fragments.push(m[1]!.replace(/\\([()\\])/g, "$1"));
  }
  const text = fragments.length > 0 ? fragments.join(" ") : rawLatin;
  const trades = parseSinacorText(text);
  return {
    trades,
    needsVisionOcr: trades.length === 0,
  };
}

/**
 * Reconcile parsed trade or OCR line-item math: `quantity * unit_price ~= total` within 3% tolerance.
 */
export function reconcileTradeMath(params: {
  quantity: number;
  unitPriceBrl: number;
  declaredTotalBrl?: number;
}): { reconciled: boolean; computedTotalBrl: number; discrepancyPct: number } {
  const computed = Number((params.quantity * params.unitPriceBrl).toFixed(2));
  if (!params.declaredTotalBrl || params.declaredTotalBrl <= 0) {
    return { reconciled: computed > 0, computedTotalBrl: computed, discrepancyPct: 0 };
  }
  const diff = Math.abs(computed - params.declaredTotalBrl);
  const pct = Number(((diff / params.declaredTotalBrl) * 100).toFixed(2));
  return { reconciled: pct <= 3.0, computedTotalBrl: computed, discrepancyPct: pct };
}
