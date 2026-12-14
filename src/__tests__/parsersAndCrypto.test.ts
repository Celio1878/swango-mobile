import { describe, expect, test } from "bun:test";
import { computeChainedVoteHash, sha256Hex } from "../engines/crypto";
import {
  parseB3CsvTrades,
  parseBankCsvOrOfx,
  parseScannedQrOrBarcode,
  parseSinacorText,
} from "../engines/parsers";
import { exportSwanGoPackage, verifySwanGoPackage } from "../engines/privacyPackages";

describe("parsers, QR/barcode, SHA-256 & privacy packages", () => {
  test("parses OFX bank statement and CSV expenses cleanly", () => {
    const ofx = `<OFX><BANKMSGSRSV1><STMTTRN><TRNAMT>-150.50<DTPOSTED>20261201<MEMO>Mercado</STMTTRN><STMTTRN><TRNAMT>5000.00<DTPOSTED>20261202<MEMO>Salario</STMTTRN></OFX>`;
    const entries = parseBankCsvOrOfx(ofx);
    expect(entries.length).toBe(2);
    expect(entries[0].entry_type).toBe("expense");
    expect(entries[0].amount_brl).toBe(150.5);
    expect(entries[1].entry_type).toBe("income");
    expect(entries[1].amount_brl).toBe(5000);
  });

  test("parses B3 CSV and SINACOR brokerage note text", () => {
    const csv = "Data;Tipo;Codigo;Quantidade;Preco\n05/12/2026;Compra;WEGE3;10;52,40\n";
    const trades = parseB3CsvTrades(csv);
    expect(trades.length).toBe(1);
    expect(trades[0].ticker).toBe("WEGE3");
    expect(trades[0].quantity).toBe(10);

    const sinacor = "Data pregao 05/12/2026\nC VISTA PETR4 100 38,50 3850,00\n";
    const sTrades = parseSinacorText(sinacor);
    expect(sTrades.length).toBe(1);
    expect(sTrades[0].ticker).toBe("PETR4");
    expect(sTrades[0].side).toBe("BUY");
  });

  test("parses SwanGo share QR, PIX EMV BR Code & 47-digit Boleto", () => {
    const share = parseScannedQrOrBarcode("https://aldeon.app/swango/share/tok_abc123");
    expect(share.kind).toBe("swango_share");
    expect(share.shareToken).toBe("tok_abc123");

    const pix = parseScannedQrOrBarcode("00020126180014br.gov.bcb.pix520400005303986540542.905802BR5909CAFETERIA6304ABCD");
    expect(pix.kind).toBe("pix_emv");
    expect(pix.amountBrl).toBe(42.9);
    expect(pix.merchantName).toBe("CAFETERIA");

    const boleto = parseScannedQrOrBarcode("00190000090123456789012345678901234560000012500");
    expect(boleto.kind).toBe("boleto");
    expect(boleto.amountBrl).toBe(125);
  });

  test("exportSwanGoPackage & verifySwanGoPackage enforce SHA-256 tamper resistance", () => {
    const pkg = exportSwanGoPackage({
      workspaceName: "Main Vault",
      privacyMode: "percentage_masked",
      payload: { surplus_brl: 2400, score: 85 },
    });
    expect(pkg.payload.surplus_brl).toBe("[MASKED_BRL]");
    expect(verifySwanGoPackage(pkg).valid).toBe(true);

    const tampered = { ...pkg, payload: { ...pkg.payload, score: 99 } };
    expect(verifySwanGoPackage(tampered).valid).toBe(false);

    const h1 = sha256Hex({ a: 1, b: 2 });
    const h2 = sha256Hex({ b: 2, a: 1 });
    expect(h1).toBe(h2);

    const chained = computeChainedVoteHash({
      previousHash: h1,
      payloadSha256: h2,
      actorEmail: "test@example.com",
      verdict: "APPROVE",
      rationale: "Solid",
    });
    expect(chained.length).toBe(64);
  });
});
