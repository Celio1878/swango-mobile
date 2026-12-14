import { round } from "./math";
import { classifyB3Ticker } from "./marketCashflow";
import type { CashflowEntry, PortfolioHolding, TradeRecord } from "./types";

function parseBrNumber(raw: string): number {
  const cleaned = (raw || "").replace(/R\$|\$/gi, "").replace(/\s+/g, "").trim();
  if (!cleaned || cleaned === "-") return 0;
  if (cleaned.includes(",") && cleaned.includes(".")) {
    return Number.parseFloat(cleaned.replace(/\./g, "").replace(",", ".")) || 0;
  }
  if (cleaned.includes(",")) {
    return Number.parseFloat(cleaned.replace(",", ".")) || 0;
  }
  return Number.parseFloat(cleaned) || 0;
}

function normalizeBrDate(raw: string): string {
  const trimmed = raw.trim();
  const brMatch = trimmed.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (brMatch) return `${brMatch[3]}-${brMatch[2]}-${brMatch[1]}`;
  const isoMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
  return new Date().toISOString().slice(0, 10);
}

export function parseB3CsvTrades(csvText: string): TradeRecord[] {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];

  const delimiter = lines[0].includes(";") ? ";" : ",";
  const headers = lines[0].split(delimiter).map((h) => h.trim().toLowerCase());
  const findIdx = (candidates: string[]) =>
    headers.findIndex((h) => candidates.some((c) => h.includes(c)));

  const dateIdx = findIdx(["data", "negócio", "negocio", "executed"]);
  const sideIdx = findIdx(["tipo", "movimentação", "movimentacao", "compra/venda", "side"]);
  const directionIdx = findIdx(["entrada/saída", "entrada/saida"]);
  const tickerIdx = findIdx(["código", "codigo", "ticker", "produto", "ativo"]);
  const qtyIdx = findIdx(["quantidade", "qtd", "quantity"]);
  const priceIdx = findIdx(["preço", "preco", "price"]);
  const totalIdx = findIdx(["valor", "total"]);
  if (tickerIdx === -1) return [];

  const records: TradeRecord[] = [];
  for (let i = 1; i < lines.length; i += 1) {
    const cols = lines[i].split(delimiter).map((c) => c.trim().replace(/^"|"$/g, ""));
    const rawTicker = cols[tickerIdx] ?? "";
    const tickerMatch = rawTicker.toUpperCase().match(/[A-Z]{4}\d{1,2}/);
    if (!tickerMatch) continue;
    const ticker = tickerMatch[0];
    const qty = Math.abs(parseBrNumber(cols[qtyIdx] ?? "0"));
    let unitPrice = Math.abs(parseBrNumber(cols[priceIdx] ?? "0"));
    const total = Math.abs(parseBrNumber(cols[totalIdx] ?? "0"));
    if (unitPrice === 0 && qty > 0 && total > 0) unitPrice = round(total / qty, 4);

    const rawSide = (cols[sideIdx] ?? "").toUpperCase();
    const rawDir = directionIdx >= 0 ? (cols[directionIdx] ?? "").toUpperCase() : "";
    let side: TradeRecord["side"] = "BUY";
    if (rawSide.includes("DIV") || rawSide.includes("REND")) side = "DIVIDEND";
    else if (rawSide.includes("JCP") || rawSide.includes("JUROS")) side = "JCP";
    else if (
      rawSide.includes("VEND") ||
      rawSide === "V" ||
      rawSide === "SELL" ||
      rawDir.includes("DEB") ||
      rawDir.includes("DÉB")
    ) {
      side = "SELL";
    }

    const executedOn = normalizeBrDate(cols[dateIdx] ?? "");
    records.push({
      id: `b3-${executedOn}-${ticker}-${side}-${i}`,
      ticker,
      asset_class: classifyB3Ticker(ticker),
      side,
      trade_mode: side === "DIVIDEND" || side === "JCP" ? "income" : "swing",
      quantity: qty,
      unit_price_brl: unitPrice,
      fees_brl: 0,
      executed_on: executedOn,
      source_type: "b3_xlsx",
    });
  }
  return records;
}

export function parseUsBrokerageCsv(csvText: string, ptaxUsdBrl = 5.5): TradeRecord[] {
  const lines = csvText
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];
  const headerLine = lines[0];
  const sep =
    (headerLine.match(/;/g)?.length ?? 0) >= (headerLine.match(/,/g)?.length ?? 0) ? ";" : ",";
  const headers = headerLine.split(sep).map((h) => h.replace(/^"|"$/g, "").trim().toLowerCase());
  const fx = ptaxUsdBrl > 0 ? ptaxUsdBrl : 5.5;
  const out: TradeRecord[] = [];

  for (let i = 1; i < lines.length; i += 1) {
    const cols = lines[i].split(sep).map((c) => c.replace(/^"|"$/g, "").trim());
    const row: Record<string, string> = {};
    headers.forEach((h, idx) => {
      row[h] = cols[idx] ?? "";
    });
    const symbol = (
      row.symbol ||
      row.ticker ||
      row.ativo ||
      row.instrument ||
      row.code ||
      ""
    )
      .toUpperCase()
      .replace(/[^A-Z0-9.-]/g, "");
    if (!symbol || symbol.length > 10) continue;

    const actionRaw = (
      row.action ||
      row.side ||
      row.type ||
      row["operação"] ||
      row.operacao ||
      row.tipo ||
      ""
    ).toUpperCase();
    const rawQty = parseBrNumber(row.quantity || row.qty || row.shares || row.quantidade || "0");
    const side: TradeRecord["side"] = actionRaw.includes("DIV")
      ? "DIVIDEND"
      : actionRaw.includes("SELL") || actionRaw.includes("VENDA") || actionRaw.includes("SLD") || rawQty < 0
        ? "SELL"
        : "BUY";
    const qty = Math.abs(rawQty);
    if (qty <= 0 && side !== "DIVIDEND") continue;

    const priceRaw = Math.abs(
      parseBrNumber(
        row.price || row["trade price"] || row["unit price"] || row["preço"] || row.preco || "0"
      )
    );
    const feeRaw = Math.abs(
      parseBrNumber(row.commission || row.fee || row.fees || row.corretagem || "0")
    );
    const currency = (row.currency || row.moeda || "USD").toUpperCase();
    const mult = currency === "BRL" ? 1 : fx;

    const dtRaw = (row.date || row["trade date"] || row["date/time"] || row.data || "").slice(0, 10);
    const isoDate = normalizeBrDate(dtRaw);

    out.push({
      id: `us-${isoDate}-${symbol}-${i}`,
      ticker: symbol,
      asset_class: "US_STOCK",
      side,
      trade_mode: side === "DIVIDEND" ? "income" : "swing",
      quantity: round(qty, 6),
      unit_price_brl: round(priceRaw * mult, 4),
      fees_brl: round(feeRaw * mult, 4),
      executed_on: isoDate,
      source_type: "us_broker_csv",
    });
  }
  return out;
}

export function parsePortfolioCsv(csvText: string): PortfolioHolding[] {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];

  const delimiter = lines[0].includes(";") ? ";" : ",";
  const headers = lines[0].split(delimiter).map((h) => h.trim().toLowerCase());
  const findIdx = (candidates: string[]) =>
    headers.findIndex((h) => candidates.some((c) => h.includes(c)));

  const tickerIdx = findIdx(["ticker", "código", "codigo", "ativo", "produto"]);
  const qtyIdx = findIdx(["quantidade", "qtd", "quantity", "cotas"]);
  const avgIdx = findIdx(["médio", "medio", "avg", "custo"]);
  const curIdx = findIdx(["atual", "preço", "preco", "price", "cotação", "cotacao", "fechamento"]);
  const secIdx = findIdx(["setor", "sector"]);
  if (tickerIdx === -1 || qtyIdx === -1) return [];

  const holdings: PortfolioHolding[] = [];
  for (let i = 1; i < lines.length; i += 1) {
    const cols = lines[i].split(delimiter).map((c) => c.trim().replace(/^"|"$/g, ""));
    const rawTicker = cols[tickerIdx] ?? "";
    const tickerMatch = rawTicker.toUpperCase().match(/[A-Z]{4}\d{1,2}/);
    if (!tickerMatch) continue;
    const ticker = tickerMatch[0];
    const quantity = Math.abs(parseBrNumber(cols[qtyIdx] ?? "0"));
    if (quantity <= 0) continue;
    const avgCost = avgIdx >= 0 ? Math.abs(parseBrNumber(cols[avgIdx] ?? "0")) : 0;
    const currentPrice = curIdx >= 0 ? Math.abs(parseBrNumber(cols[curIdx] ?? "0")) : avgCost;

    holdings.push({
      ticker,
      asset_class: classifyB3Ticker(ticker),
      sector: (secIdx >= 0 ? cols[secIdx] : "") || "Carteira CSV",
      quantity,
      avg_cost_brl: avgCost || currentPrice,
      current_price_brl: currentPrice || avgCost,
      source_type: "b3_xlsx",
    });
  }
  return holdings;
}

export function parseBankCsvOrOfx(content: string): CashflowEntry[] {
  const trimmed = content.trim();
  if (!trimmed) return [];

  const essentialKw =
    /(aluguel|condominio|condomínio|energia|luz|agua|água|internet|mercado|supermercado|farmacia|farmácia|plano de saude|saúde|educa)/i;

  if (trimmed.includes("<OFX>") || trimmed.includes("<STMTTRN>")) {
    const blocks = trimmed.split(/<STMTTRN>/i).slice(1);
    return blocks
      .map((block, idx): CashflowEntry | null => {
        const dateMatch = block.match(/<DTPOSTED>(\d{8})/i);
        const amtMatch = block.match(/<TRNAMT>([-+]?\d+(?:[.,]\d+)?)/i);
        const memoMatch = block.match(/<MEMO>([^\r\n<]+)/i) || block.match(/<NAME>([^\r\n<]+)/i);
        if (!amtMatch) return null;
        const amount = parseBrNumber(amtMatch[1]);
        const occurred = dateMatch
          ? `${dateMatch[1].slice(0, 4)}-${dateMatch[1].slice(4, 6)}-${dateMatch[1].slice(6, 8)}`
          : new Date().toISOString().slice(0, 10);
        const desc = (memoMatch?.[1] ?? "Lançamento Bancário").trim();
        const isExpense = amount < 0;
        return {
          id: `ofx-${occurred}-${idx + 1}`,
          entry_type: isExpense ? "expense" : "income",
          category: isExpense ? (essentialKw.test(desc) ? "Essenciais" : "Estilo de Vida") : "Receita Bancária",
          description: desc,
          amount_brl: round(Math.abs(amount), 2),
          is_essential: isExpense ? essentialKw.test(desc) : false,
          competence_month: occurred.slice(0, 7),
          occurred_on: occurred,
          source_type: "csv_ofx",
          verification_status: "unverified",
        };
      })
      .filter((item): item is CashflowEntry => Boolean(item));
  }

  const lines = trimmed
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];
  const delimiter = lines[0].includes(";") ? ";" : ",";
  const headers = lines[0].split(delimiter).map((h) => h.trim().toLowerCase());
  const dateIdx = Math.max(0, headers.findIndex((h) => h.includes("data") || h.includes("date")));
  const descIdx = Math.max(
    1,
    headers.findIndex(
      (h) => h.includes("descri") || h.includes("hist") || h.includes("memo") || h.includes("title")
    )
  );
  const valIdx = Math.max(
    2,
    headers.findIndex((h) => h.includes("valor") || h.includes("amount") || h.includes("quantia"))
  );
  const catIdx = headers.findIndex((h) => h.includes("categ"));

  const entries: CashflowEntry[] = [];
  for (let i = 1; i < lines.length; i += 1) {
    const cols = lines[i].split(delimiter).map((c) => c.trim().replace(/^"|"$/g, ""));
    const rawVal = parseBrNumber(cols[valIdx] ?? "0");
    if (rawVal === 0) continue;
    const occurred = normalizeBrDate(cols[dateIdx] ?? "");
    const desc = cols[descIdx] || "Extrato Bancário";
    const isExpense = rawVal < 0;
    const explicitCat = catIdx >= 0 ? cols[catIdx] : "";
    entries.push({
      id: `bank-csv-${occurred}-${i}`,
      entry_type: isExpense ? "expense" : "income",
      category:
        explicitCat || (isExpense ? (essentialKw.test(desc) ? "Essenciais" : "Estilo de Vida") : "Salário / Crédito"),
      description: desc,
      amount_brl: round(Math.abs(rawVal), 2),
      is_essential: isExpense ? essentialKw.test(desc) : false,
      competence_month: occurred.slice(0, 7),
      occurred_on: occurred,
      source_type: "csv_ofx",
      verification_status: "unverified",
    });
  }
  return entries;
}

export function parseSinacorText(text: string): TradeRecord[] {
  const dateMatch = text.match(/(\d{2}\/\d{2}\/\d{4})/);
  const execDate = dateMatch ? normalizeBrDate(dateMatch[1]) : new Date().toISOString().slice(0, 10);
  const lines = text.split(/\r?\n/);
  const results: TradeRecord[] = [];
  const rowRegex =
    /\b([CV])\s+(?:VISTA|FRACIONARIO|OPCOES)?\s*([A-Z]{4}\d{1,2})F?\b[^\d]*(\d+)\s+([\d.,]+)\s+([\d.,]+)/i;

  lines.forEach((line, idx) => {
    const m = line.toUpperCase().match(rowRegex);
    if (!m) return;
    const [, cv, ticker, rawQty, rawPrice] = m;
    results.push({
      id: `sinacor-${execDate}-${idx}-${ticker}`,
      ticker,
      asset_class: classifyB3Ticker(ticker),
      side: cv === "V" ? "SELL" : "BUY",
      trade_mode: "swing",
      quantity: Number.parseInt(rawQty, 10),
      unit_price_brl: parseBrNumber(rawPrice),
      fees_brl: 0,
      executed_on: execDate,
      source_type: "nota_pdf",
    });
  });

  return results;
}

export interface ScannedPaymentQr {
  kind: "swango_share" | "pix_emv" | "boleto" | "unknown";
  shareToken?: string;
  merchantName?: string;
  amountBrl?: number;
  rawPayload: string;
}

function parseEmvTlvs(payload: string): Map<string, string> {
  const tags = new Map<string, string>();
  let idx = 0;
  while (idx + 4 <= payload.length) {
    const tag = payload.slice(idx, idx + 2);
    const len = Number.parseInt(payload.slice(idx + 2, idx + 4), 10);
    if (!Number.isFinite(len) || len < 0 || idx + 4 + len > payload.length) break;
    tags.set(tag, payload.slice(idx + 4, idx + 4 + len));
    idx += 4 + len;
  }
  return tags;
}

export function parseScannedQrOrBarcode(raw: string): ScannedPaymentQr {
  const trimmed = raw.trim();
  const fragmentMatch = trimmed.match(/#((?:v1|j1)=[A-Za-z0-9_-]+)/);
  if (fragmentMatch) {
    return { kind: "swango_share", shareToken: `#${fragmentMatch[1]}`, rawPayload: trimmed };
  }
  if (/^(?:v1|j1)=[A-Za-z0-9_-]+$/.test(trimmed)) {
    return { kind: "swango_share", shareToken: `#${trimmed}`, rawPayload: trimmed };
  }
  const shareMatch =
    trimmed.match(/swango\.aldeon\.app\/share\/([A-Za-z0-9_-]+)/i) ||
    trimmed.match(/aldeon\.app\/swango\/share\/([A-Za-z0-9_-]+)/i) ||
    trimmed.match(/^swango:\/\/share\/([A-Za-z0-9_-]+)/i);
  if (shareMatch) {
    return { kind: "swango_share", shareToken: shareMatch[1], rawPayload: trimmed };
  }

  // PIX EMV BR Code (starts with 000201)
  if (trimmed.startsWith("000201")) {
    const tlvs = parseEmvTlvs(trimmed);
    const amtRaw = tlvs.get("54");
    const merchant = tlvs.get("59");
    const amt = amtRaw ? Number.parseFloat(amtRaw) : undefined;
    return {
      kind: "pix_emv",
      merchantName: merchant?.trim() || "PIX QR",
      amountBrl: amt && Number.isFinite(amt) && amt > 0 ? round(amt, 2) : undefined,
      rawPayload: trimmed,
    };
  }

  // Brazilian Boleto barcode (44 digits) or linha digitável (47/48 digits)
  const digits = trimmed.replace(/\D/g, "");
  if (digits.length === 44) {
    const cents = Number.parseInt(digits.slice(9, 19), 10);
    return {
      kind: "boleto",
      amountBrl: Number.isFinite(cents) && cents > 0 ? round(cents / 100, 2) : undefined,
      rawPayload: trimmed,
    };
  }
  if (digits.length === 47) {
    const cents = Number.parseInt(digits.slice(37, 47), 10);
    return {
      kind: "boleto",
      amountBrl: Number.isFinite(cents) && cents > 0 ? round(cents / 100, 2) : undefined,
      rawPayload: trimmed,
    };
  }

  return { kind: "unknown", rawPayload: trimmed };
}
