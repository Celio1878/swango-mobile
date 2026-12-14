import { round } from "./math";
import type { AssetClass, TradeRecord } from "./types";

export interface PreTradeTaxInput {
  ticker: string;
  assetClass: AssetClass;
  side: "BUY" | "SELL";
  tradeMode?: "swing" | "day_trade";
  quantity: number;
  proposedPriceBrl: number;
  avgCostBrl?: number;
  feesBrl?: number;
  competenceMonth: string;
  existingMonthTrades: TradeRecord[];
  priorLossSwingBrl?: number;
  priorLossDayTradeBrl?: number;
  priorLossFiiBrl?: number;
  isOffshoreExchange?: boolean;
}

export interface PreTradeTaxResult {
  ticker: string;
  asset_class: AssetClass;
  side: "BUY" | "SELL";
  gross_trade_value_brl: number;
  estimated_pnl_brl: number;
  applicable_tax_rate_pct: number;
  estimated_tax_brl: number;
  exemption_rule: string;
  remaining_exemption_headroom_brl: number;
  breaches_exemption_limit: boolean;
  net_breakeven_exit_price_brl: number;
  notes: string[];
}

const SWING_STOCK_EXEMPTION_BRL = 20_000;
const CRYPTO_DOMESTIC_EXEMPTION_BRL = 35_000;

export function simulatePreTradeTax(input: PreTradeTaxInput): PreTradeTaxResult {
  const qty = Math.max(0.0001, input.quantity);
  const price = Math.max(0.0001, input.proposedPriceBrl);
  const fees = Math.max(0, input.feesBrl ?? 0);
  const avgCost = Math.max(0, input.avgCostBrl ?? 0);
  const mode = input.tradeMode ?? "swing";
  const gross = round(qty * price, 2);
  const notes: string[] = [];

  let monthStockSales = 0;
  let monthCryptoSales = 0;
  for (const t of input.existingMonthTrades) {
    if (!t.executed_on.startsWith(input.competenceMonth) || t.side !== "SELL") continue;
    const val = t.quantity * t.unit_price_brl;
    if (t.asset_class === "STOCK" && t.trade_mode !== "day_trade") monthStockSales += val;
    if (t.asset_class === "CRYPTO") monthCryptoSales += val;
  }

  if (input.side === "BUY") {
    const rate = mode === "day_trade" || input.assetClass === "FII" ? 0.2 : 0.15;
    const breakevenExit = round(price + (fees / qty) * 2, 4);
    const headroom =
      input.assetClass === "STOCK"
        ? Math.max(0, SWING_STOCK_EXEMPTION_BRL - monthStockSales)
        : input.assetClass === "CRYPTO" && !input.isOffshoreExchange
          ? Math.max(0, CRYPTO_DOMESTIC_EXEMPTION_BRL - monthCryptoSales)
          : 0;
    const rule =
      input.assetClass === "STOCK"
        ? "Isenção mensal de R$ 20.000 em vendas swing de ações"
        : input.assetClass === "CRYPTO"
          ? input.isOffshoreExchange
            ? "Cripto Offshore (Lei 14.754): 15% anual sem isenção de R$ 35k"
            : "Isenção mensal de R$ 35.000 em corretora nacional"
          : input.assetClass === "US_STOCK"
            ? "Ativos no Exterior (Lei 14.754): 15% na declaração anual"
            : "Sem isenção de R$ 20k para esta classe (IR sobre ganho líquido na venda)";
    notes.push(`Preço mínimo de venda para sair no zero a zero com taxas: R$ ${breakevenExit.toFixed(2)}.`);
    return {
      ticker: input.ticker.trim().toUpperCase(),
      asset_class: input.assetClass,
      side: "BUY",
      gross_trade_value_brl: gross,
      estimated_pnl_brl: 0,
      applicable_tax_rate_pct: round(rate * 100, 1),
      estimated_tax_brl: 0,
      exemption_rule: rule,
      remaining_exemption_headroom_brl: round(headroom, 2),
      breaches_exemption_limit: false,
      net_breakeven_exit_price_brl: breakevenExit,
      notes,
    };
  }

  const costBasis = avgCost > 0 ? avgCost * qty : gross;
  const estPnl = round(gross - costBasis - fees, 2);
  let rate = 0.15;
  let lossBucket = input.priorLossSwingBrl ?? 0;
  let headroom = 0;
  let breaches = false;
  let rule = "ETFs e BDRs: 15% sem isenção de R$ 20k";

  if (mode === "day_trade") {
    rate = 0.2;
    lossBucket = input.priorLossDayTradeBrl ?? 0;
    rule = "Day Trade: 20% sem isenção de R$ 20k";
  } else if (input.assetClass === "FII") {
    rate = 0.2;
    lossBucket = input.priorLossFiiBrl ?? 0;
    rule = "FIIs: 20% sobre ganho de capital (sem isenção)";
  } else if (input.assetClass === "STOCK") {
    const projected = monthStockSales + gross;
    headroom = round(Math.max(0, SWING_STOCK_EXEMPTION_BRL - projected), 2);
    if (projected <= SWING_STOCK_EXEMPTION_BRL) {
      rate = 0;
      rule = "Isento (vendas mensais de ações <= R$ 20.000)";
      notes.push(`Restam R$ ${headroom.toFixed(2)} de margem isenta no mês.`);
    } else {
      breaches = monthStockSales <= SWING_STOCK_EXEMPTION_BRL;
      rule = "Tributável 15% (vendas mensais > R$ 20.000)";
      if (breaches) {
        notes.push(`ALERTA FISCAL: esta venda eleva as vendas do mês para R$ ${projected.toFixed(2)} (> R$ 20.000)!`);
      }
    }
  } else if (input.assetClass === "CRYPTO") {
    if (input.isOffshoreExchange) {
      rate = 0.15;
      rule = "Cripto Offshore (Lei 14.754/2023): 15% anual sem isenção";
    } else {
      const projected = monthCryptoSales + gross;
      headroom = round(Math.max(0, CRYPTO_DOMESTIC_EXEMPTION_BRL - projected), 2);
      if (projected <= CRYPTO_DOMESTIC_EXEMPTION_BRL) {
        rate = 0;
        rule = "Isento (vendas cripto nacional <= R$ 35.000/mês)";
      } else {
        breaches = monthCryptoSales <= CRYPTO_DOMESTIC_EXEMPTION_BRL;
        rate = 0.15;
        rule = "Tributável 15% (vendas cripto > R$ 35.000/mês)";
      }
    }
  } else if (input.assetClass === "US_STOCK") {
    rate = 0.15;
    rule = "Ativos no Exterior (Lei 14.754/2023): 15% na declaração anual";
  }

  const taxableGain = estPnl > 0 && rate > 0 ? Math.max(0, estPnl - lossBucket) : 0;
  const estTax = round(taxableGain * rate, 2);
  const breakevenExit = round(avgCost > 0 ? avgCost + fees / qty : price, 4);

  return {
    ticker: input.ticker.trim().toUpperCase(),
    asset_class: input.assetClass,
    side: "SELL",
    gross_trade_value_brl: gross,
    estimated_pnl_brl: estPnl,
    applicable_tax_rate_pct: round(rate * 100, 1),
    estimated_tax_brl: estTax,
    exemption_rule: rule,
    remaining_exemption_headroom_brl: headroom,
    breaches_exemption_limit: breaches,
    net_breakeven_exit_price_brl: breakevenExit,
    notes,
  };
}
