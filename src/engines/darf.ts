import { round } from "./math";
import type { DarfResult, TradeRecord } from "./types";

export interface DarfInput {
  competenceMonth: string;
  trades: TradeRecord[];
  previousLossCarryforward?: {
    swing?: number;
    day_trade?: number;
    fii?: number;
  };
}

export function calculateMonthlyDarf(input: DarfInput): DarfResult {
  const { competenceMonth, trades, previousLossCarryforward } = input;
  let lossSwing = Math.max(0, previousLossCarryforward?.swing ?? 0);
  let lossDay = Math.max(0, previousLossCarryforward?.day_trade ?? 0);
  let lossFii = Math.max(0, previousLossCarryforward?.fii ?? 0);

  const monthTrades = trades.filter(
    (t) => t.executed_on.startsWith(competenceMonth) && t.side === "SELL"
  );

  let grossStockSwingSales = 0;
  let stockSwingPnl = 0;
  let etfBdrSwingPnl = 0;
  let dayTradePnl = 0;
  let fiiPnl = 0;
  let irrf = 0;

  for (const t of monthTrades) {
    const gross = t.quantity * t.unit_price_brl;
    const pnl = t.realized_pnl_brl ?? 0;

    if (t.asset_class === "FII") {
      fiiPnl += pnl;
      if (pnl > 0) irrf += gross * 0.00005;
    } else if (t.trade_mode === "day_trade") {
      dayTradePnl += pnl;
      if (pnl > 0) irrf += pnl * 0.01;
    } else if (t.asset_class === "STOCK") {
      grossStockSwingSales += gross;
      stockSwingPnl += pnl;
      irrf += gross * 0.00005;
    } else {
      etfBdrSwingPnl += pnl;
      irrf += gross * 0.00005;
    }
  }

  const notes: string[] = [];
  const exempt20k = grossStockSwingSales <= 20000;
  let taxableSwing = 0;

  if (exempt20k) {
    if (stockSwingPnl > 0) {
      notes.push(
        `Isenção Art. 3º (ações swing até R$ 20.000/mês): vendas brutas de R$ ${round(grossStockSwingSales, 2).toFixed(2)} isentam R$ ${round(stockSwingPnl, 2).toFixed(2)} de lucro.`
      );
    } else if (stockSwingPnl < 0) {
      lossSwing += Math.abs(stockSwingPnl);
    }
  } else {
    taxableSwing += stockSwingPnl;
    notes.push(
      `Vendas de ações em swing acima de R$ 20.000/mês (R$ ${round(grossStockSwingSales, 2).toFixed(2)}): alíquota 15% aplicável.`
    );
  }

  taxableSwing += etfBdrSwingPnl;

  let netSwing = 0;
  if (taxableSwing < 0) {
    lossSwing += Math.abs(taxableSwing);
  } else if (taxableSwing > 0) {
    const compensated = Math.min(taxableSwing, lossSwing);
    lossSwing -= compensated;
    netSwing = taxableSwing - compensated;
  }

  let netDay = 0;
  if (dayTradePnl < 0) {
    lossDay += Math.abs(dayTradePnl);
  } else if (dayTradePnl > 0) {
    const compensated = Math.min(dayTradePnl, lossDay);
    lossDay -= compensated;
    netDay = dayTradePnl - compensated;
  }

  let netFii = 0;
  if (fiiPnl < 0) {
    lossFii += Math.abs(fiiPnl);
  } else if (fiiPnl > 0) {
    const compensated = Math.min(fiiPnl, lossFii);
    lossFii -= compensated;
    netFii = fiiPnl - compensated;
  }

  const taxSwing = round(netSwing * 0.15, 2);
  const taxDay = round(netDay * 0.2, 2);
  const taxFii = round(netFii * 0.2, 2);
  const totalDue = round(Math.max(0, taxSwing + taxDay + taxFii - irrf), 2);

  if (totalDue > 0 && totalDue < 10) {
    notes.push("DARF inferior a R$ 10,00 é acumulado para o mês seguinte conforme regra da Receita Federal.");
  }
  if (fiiPnl > 0) {
    notes.push("FIIs não têm faixa de isenção de R$ 20k sobre ganho de capital: alíquota fixa de 20%.");
  }
  if (etfBdrSwingPnl > 0) {
    notes.push("ETFs e BDRs não contam com isenção de R$ 20k (15% em swing trade).");
  }

  let status: DarfResult["status"] = "exempt";
  if (totalDue >= 10) status = "pending";
  else if (lossSwing + lossDay + lossFii > 0 && monthTrades.length > 0 && totalDue === 0) {
    status = "loss_carryforward";
  }

  return {
    competence_month: competenceMonth,
    gross_stock_swing_sales_brl: round(grossStockSwingSales, 2),
    swing_stock_exempt_20k: exempt20k,
    swing_stock_pnl_brl: round(stockSwingPnl, 2),
    day_trade_pnl_brl: round(dayTradePnl, 2),
    fii_pnl_brl: round(fiiPnl, 2),
    etf_bdr_pnl_brl: round(etfBdrSwingPnl, 2),
    irrf_withheld_brl: round(irrf, 2),
    tax_due_swing_brl: taxSwing,
    tax_due_day_trade_brl: taxDay,
    tax_due_fii_brl: taxFii,
    total_darf_due_brl: totalDue,
    darf_code: "6015",
    status,
    remaining_loss_swing_brl: round(lossSwing, 2),
    remaining_loss_day_trade_brl: round(lossDay, 2),
    remaining_loss_fii_brl: round(lossFii, 2),
    notes,
  };
}
