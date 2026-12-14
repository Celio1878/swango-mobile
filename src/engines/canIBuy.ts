import { clamp, round } from "./math";
import type {
  AssetClass,
  B3AssetSnapshot,
  BuyVerdict,
  CanIBuyResult,
  CashflowSummary,
  ChecklistItem,
  FinanceTrafficLight,
  PaymentMathSummary,
  PaymentMethodType,
  PortfolioHolding,
  PurchaseType,
} from "./types";

export interface CanIBuyInput {
  asset?: B3AssetSnapshot;
  purchaseType?: PurchaseType;
  itemName?: string;
  paymentMethod?: PaymentMethodType;
  installmentsCount?: number;
  cashDiscountPct?: number;
  creditInterestMonthlyPct?: number;
  proposedAmountBrl: number;
  cashflow: CashflowSummary;
  holdings: PortfolioHolding[];
  targetAllocationPct?: Record<AssetClass, number>;
  riskProfile?: "conservative" | "moderate" | "aggressive";
  cdiAnnualPct?: number;
  lang?: "en" | "pt";
}

const DEFAULT_TARGETS: Record<AssetClass, number> = {
  STOCK: 40,
  FII: 30,
  ETF: 15,
  BDR: 15,
  CRYPTO: 0,
  US_STOCK: 0,
};

function computeAllocationPct(
  holdings: PortfolioHolding[],
  extraTicker?: { asset_class: AssetClass; amount_brl: number }
): Record<AssetClass, number> {
  const totals: Record<AssetClass, number> = {
    STOCK: 0,
    FII: 0,
    ETF: 0,
    BDR: 0,
    CRYPTO: 0,
    US_STOCK: 0,
  };
  for (const h of holdings) {
    totals[h.asset_class] = (totals[h.asset_class] ?? 0) + Math.max(0, h.quantity * h.current_price_brl);
  }
  if (extraTicker && extraTicker.amount_brl > 0) {
    totals[extraTicker.asset_class] = (totals[extraTicker.asset_class] ?? 0) + extraTicker.amount_brl;
  }
  const grandTotal = Object.values(totals).reduce((a, b) => a + b, 0);
  if (grandTotal <= 0) return { STOCK: 0, FII: 0, ETF: 0, BDR: 0, CRYPTO: 0, US_STOCK: 0 };
  return {
    STOCK: round((totals.STOCK / grandTotal) * 100, 1),
    FII: round((totals.FII / grandTotal) * 100, 1),
    ETF: round((totals.ETF / grandTotal) * 100, 1),
    BDR: round((totals.BDR / grandTotal) * 100, 1),
    CRYPTO: round((totals.CRYPTO / grandTotal) * 100, 1),
    US_STOCK: round((totals.US_STOCK / grandTotal) * 100, 1),
  };
}

export function computePaymentMath(params: {
  amountBrl: number;
  installmentsCount: number;
  cashDiscountPct: number;
  creditInterestMonthlyPct: number;
  cdiAnnualPct?: number;
  canBuy: boolean;
  lang?: "en" | "pt";
}): PaymentMathSummary {
  const isPt = (params.lang ?? "pt") === "pt";
  const n = Math.max(1, Math.min(24, Math.round(params.installmentsCount || 1)));
  const discountPct = clamp(params.cashDiscountPct || 0, 0, 50);
  const cashNet = round(params.amountBrl * (1 - discountPct / 100), 2);

  const interestMonthly = Math.max(0, params.creditInterestMonthlyPct || 0) / 100;
  let monthlyInstallment = params.amountBrl / n;
  if (interestMonthly > 0 && n > 1) {
    const factor = (interestMonthly * (1 + interestMonthly) ** n) / ((1 + interestMonthly) ** n - 1);
    monthlyInstallment = params.amountBrl * factor;
  }
  const installmentsTotal = round(monthlyInstallment * n, 2);

  const cdiAnnual = Math.max(0, params.cdiAnnualPct ?? 0);
  const netCdiMonthly = cdiAnnual > 0 ? (1 + (cdiAnnual * 0.825) / 100) ** (1 / 12) - 1 : 0;
  let npv = 0;
  for (let k = 1; k <= n; k += 1) {
    npv += netCdiMonthly > 0 ? monthlyInstallment / (1 + netCdiMonthly) ** k : monthlyInstallment;
  }
  const installmentsNpv = round(npv, 2);
  const cdiSaved = round(Math.abs(cashNet - installmentsNpv), 2);

  if (!params.canBuy) {
    return {
      cash_net_amount_brl: cashNet,
      installments_total_brl: installmentsTotal,
      installments_npv_cdi_brl: installmentsNpv,
      cdi_saved_brl: cdiSaved,
      recommended_payment: "DO_NOT_BUY",
      explanation: isPt
        ? "Orçamento no limite ou sem margem segura de caixa e crédito no momento. Vale adiar a compra e proteger sua reserva."
        : "Budget is over limit or lacks safe cash and credit headroom right now. Delay the purchase to protect your reserve.",
    };
  }

  if (n === 1 || cashNet <= installmentsNpv) {
    return {
      cash_net_amount_brl: cashNet,
      installments_total_brl: installmentsTotal,
      installments_npv_cdi_brl: installmentsNpv,
      cdi_saved_brl: cdiSaved,
      recommended_payment: "CASH_PIX",
      explanation: isPt
        ? `Pagar à vista no PIX (R$ ${cashNet.toFixed(2)}) compensa mais do que parcelar em ${n}x (valor presente R$ ${installmentsNpv.toFixed(2)}), economizando R$ ${cdiSaved.toFixed(2)}.`
        : `Paying upfront via PIX (R$ ${cashNet.toFixed(2)}) beats paying in ${n} installments (present cost R$ ${installmentsNpv.toFixed(2)}), saving R$ ${cdiSaved.toFixed(2)}.`,
    };
  }

  return {
    cash_net_amount_brl: cashNet,
    installments_total_brl: installmentsTotal,
    installments_npv_cdi_brl: installmentsNpv,
    cdi_saved_brl: cdiSaved,
    recommended_payment: "CREDIT_INSTALLMENTS",
    explanation: isPt
      ? `Parcelar em ${n}x sem comprometer o caixa (valor presente R$ ${installmentsNpv.toFixed(2)}) supera à vista (R$ ${cashNet.toFixed(2)}) deixando o capital no CDI (${cdiAnnual}% a.a., ganho est. R$ ${cdiSaved.toFixed(2)}).`
      : `Paying in ${n} installments without straining cash (present cost R$ ${installmentsNpv.toFixed(2)}) beats upfront (R$ ${cashNet.toFixed(2)}) by keeping capital earning CDI (${cdiAnnual}% p.a., est. gain R$ ${cdiSaved.toFixed(2)}).`,
  };
}

export function evaluateCanIBuy(input: CanIBuyInput): CanIBuyResult {
  const lang = input.lang ?? "pt";
  const isPt = lang === "pt";
  const purchaseType: PurchaseType = input.purchaseType ?? "b3_asset";
  const isMarket =
    purchaseType === "b3_asset" || purchaseType === "crypto" || purchaseType === "us_stock";
  const defaultItemLabel = isPt ? "Compra Planejada" : "Planned Purchase";
  const asset: B3AssetSnapshot = input.asset ?? {
    ticker: "ORCAMENTO",
    company_name: input.itemName?.trim() || defaultItemLabel,
    sector: isPt ? "Orçamento Pessoal" : "Personal Budget",
    subsector: "",
    asset_class: "STOCK",
    close_price_brl: input.proposedAmountBrl,
    price_change_1d_pct: 0,
    price_change_12m_pct: 0,
    price_history_12m: [],
    fundamentals_4q: [],
    multiples: { dy_12m_pct: 0 },
    deterministic_score: 70,
    last_cvm_filing_version: "MANUAL",
    data_source: "user_uploaded",
  };

  const paymentMethod: PaymentMethodType = input.paymentMethod ?? "cash_pix";
  const installmentsCount =
    paymentMethod === "credit_installments" ? Math.max(1, Math.min(24, input.installmentsCount ?? 1)) : 1;
  const cashDiscountPct = clamp(input.cashDiscountPct ?? 0, 0, 50);
  const creditInterestMonthlyPct = clamp(input.creditInterestMonthlyPct ?? 0, 0, 20);
  const {
    proposedAmountBrl,
    cashflow,
    holdings,
    targetAllocationPct = DEFAULT_TARGETS,
    riskProfile = "moderate",
  } = input;

  const displayName = (input.itemName?.trim() || (isMarket ? asset.ticker : defaultItemLabel)).trim();
  const essentialBase = cashflow.monthly_essential_expenses_brl;
  const currentReserveMonths =
    essentialBase > 0 ? cashflow.liquid_emergency_reserve_brl / essentialBase : 0;

  const checkingCash = Math.max(0, cashflow.available_checking_cash_brl ?? 0);
  const creditLimit = Math.max(0, cashflow.credit_card_limit_brl ?? 0);
  const creditUsedBefore = Math.max(0, cashflow.credit_card_used_brl ?? 0);
  const existingInstallments = Math.max(0, cashflow.monthly_existing_installments_brl ?? 0);
  const surplus = cashflow.monthly_investable_surplus_brl;

  const effectiveCashNet = round(proposedAmountBrl * (1 - cashDiscountPct / 100), 2);
  const monthlyInstallmentBrl =
    paymentMethod === "credit_installments"
      ? round(
          creditInterestMonthlyPct > 0 && installmentsCount > 1
            ? (proposedAmountBrl *
                ((creditInterestMonthlyPct / 100) *
                  (1 + creditInterestMonthlyPct / 100) ** installmentsCount)) /
                ((1 + creditInterestMonthlyPct / 100) ** installmentsCount - 1)
            : proposedAmountBrl / installmentsCount,
          2
        )
      : 0;

  const immediateCashDraw =
    paymentMethod === "cash_pix" ? effectiveCashNet : monthlyInstallmentBrl;
  const liquidPool = checkingCash + Math.max(0, surplus);
  const availableCashAfterBrl = round(liquidPool - immediateCashDraw, 2);
  const reserveDip = Math.max(0, immediateCashDraw - liquidPool);
  const reserveAfterBrl = Math.max(0, cashflow.liquid_emergency_reserve_brl - reserveDip);
  const reserveMonthsAfter =
    essentialBase > 0 ? round(reserveAfterBrl / essentialBase, 1) : 0;

  const creditAdded = paymentMethod === "credit_installments" ? proposedAmountBrl : 0;
  const creditUsedAfter = creditUsedBefore + creditAdded;
  const availableCreditAfterBrl = round(Math.max(0, creditLimit - creditUsedAfter), 2);
  const creditUtilizationAfterPct = round(
    creditLimit > 0 ? (creditUsedAfter / creditLimit) * 100 : creditAdded > 0 ? 100 : 0,
    1
  );

  const incomeBase = cashflow.monthly_income_brl;
  const monthlyCommittedAfter =
    cashflow.monthly_essential_expenses_brl +
    cashflow.monthly_lifestyle_expenses_brl +
    existingInstallments +
    (paymentMethod === "credit_installments" ? monthlyInstallmentBrl : 0);
  const incomeCommitmentAfterPct =
    incomeBase > 0 ? round((monthlyCommittedAfter / incomeBase) * 100, 1) : monthlyCommittedAfter > 0 ? 100 : 0;

  const outflowToCompare =
    paymentMethod === "credit_installments" ? monthlyInstallmentBrl : effectiveCashNet;
  const surplusRatio = surplus > 0 ? outflowToCompare / surplus : 10;

  const hasBudgetBaseline =
    incomeBase > 0 || cashflow.liquid_emergency_reserve_brl > 0 || checkingCash > 0 || creditLimit > 0;

  let affordability = hasBudgetBaseline ? 85 : 20;
  if (cashflow.has_revolving_debt) affordability -= 55;
  if (essentialBase > 0 && currentReserveMonths < cashflow.emergency_fund_target_months) {
    const coverage = clamp(currentReserveMonths / cashflow.emergency_fund_target_months, 0, 1);
    affordability -= Math.round((1 - coverage) * 45);
  }
  if (paymentMethod === "credit_installments" && creditUsedAfter > creditLimit) {
    affordability -= 45;
  } else if (paymentMethod === "cash_pix" && effectiveCashNet > liquidPool) {
    affordability -= 35;
  }
  if (surplus <= 0) affordability -= 35;
  else if (surplusRatio > 1.5) affordability -= 25;
  else if (surplusRatio > 1.0) affordability -= 12;
  else if (surplusRatio <= 0.7) affordability += 10;
  affordability = Math.round(clamp(affordability));

  const assetQuality = isMarket
    ? Math.round(clamp(asset.deterministic_score))
    : Math.round(
        clamp(
          85 -
            creditInterestMonthlyPct * 16 +
            (cashDiscountPct >= 5 ? 10 : cashDiscountPct > 0 ? 5 : 0)
        )
      );

  const preAlloc = computeAllocationPct(holdings);
  const postAlloc = isMarket
    ? computeAllocationPct(holdings, {
        asset_class: asset.asset_class,
        amount_brl: proposedAmountBrl,
      })
    : preAlloc;

  const currentPortfolioTotal = holdings.reduce(
    (sum, h) => sum + h.quantity * h.current_price_brl,
    0
  );
  const existingTickerVal = holdings
    .filter((h) => h.ticker === asset.ticker)
    .reduce((sum, h) => sum + h.quantity * h.current_price_brl, 0);
  const postTotal = Math.max(1, currentPortfolioTotal + proposedAmountBrl);
  const postSingleConcentrationPct = round(
    ((existingTickerVal + proposedAmountBrl) / postTotal) * 100,
    1
  );
  const classGap = targetAllocationPct[asset.asset_class] - preAlloc[asset.asset_class];
  const postClassOver = postAlloc[asset.asset_class] - targetAllocationPct[asset.asset_class];

  let portfolioFit = 76;
  if (isMarket) {
    portfolioFit = 72;
    if (classGap >= 2) portfolioFit += 18;
    else if (postClassOver > 10) portfolioFit -= 24;
    if (postSingleConcentrationPct > 20) portfolioFit -= 26;
    else if (postSingleConcentrationPct <= 12) portfolioFit += 8;

    if (riskProfile === "conservative" && asset.asset_class === "BDR" && postAlloc.BDR > 12) {
      portfolioFit -= 15;
    }
    if (riskProfile === "aggressive" && (asset.asset_class === "STOCK" || asset.asset_class === "BDR")) {
      portfolioFit += 4;
    }
  } else {
    if (!hasBudgetBaseline) portfolioFit = 40;
    else if (incomeCommitmentAfterPct <= 65 && creditUtilizationAfterPct <= 45) portfolioFit = 90;
    else if (incomeCommitmentAfterPct > 80 || creditUtilizationAfterPct > 75) portfolioFit = 38;
  }
  portfolioFit = Math.round(clamp(portfolioFit));

  const totalScore = Math.round(
    clamp(affordability * 0.4 + assetQuality * 0.35 + portfolioFit * 0.25)
  );

  let verdict: BuyVerdict;
  let financeTrafficLight: FinanceTrafficLight;
  let headline: string;

  const hardBlocked =
    !hasBudgetBaseline ||
    cashflow.has_revolving_debt ||
    (essentialBase > 0 && currentReserveMonths < cashflow.emergency_fund_target_months * 0.5) ||
    (paymentMethod === "credit_installments" && creditUsedAfter > creditLimit) ||
    incomeCommitmentAfterPct > 85;

  if (hardBlocked) {
    verdict = !hasBudgetBaseline ? "HOLD_BUDGET_CONSTRAINED" : "AVOID_RISK_MISMATCH";
    financeTrafficLight = "RED";
    headline = !hasBudgetBaseline
      ? isPt
        ? "Dados de caixa não informados: importe um extrato ou configure renda, saldo livre e limite antes de validar compras."
        : "Cashflow data missing: import a statement or configure income, free cash, and card limit before verifying purchases."
      : cashflow.has_revolving_debt
        ? isPt
          ? "No limite: dívida rotativa ativa detectada — quite os juros altos antes de novas compras."
          : "Over limit: active revolving debt detected — clear high-interest balances before making new purchases."
        : paymentMethod === "credit_installments" && creditUsedAfter > creditLimit
          ? isPt
            ? `No limite: a compra ultrapassa o limite disponível do cartão (R$ ${Math.max(0, creditLimit - creditUsedBefore).toFixed(2)}).`
            : `Over limit: this purchase exceeds your available card limit (R$ ${Math.max(0, creditLimit - creditUsedBefore).toFixed(2)}).`
          : isPt
            ? `No limite: reserva de emergência abaixo da meta (${round(currentReserveMonths, 1)} meses). Proteja seu caixa primeiro.`
            : `Over limit: emergency reserve is below target (${round(currentReserveMonths, 1)} months). Protect your cash first.`;
  } else if (totalScore >= 76 && affordability >= 70 && creditUtilizationAfterPct <= 55) {
    verdict = "STRONG_BUY_FIT";
    financeTrafficLight = "GREEN";
    headline = isPt
      ? `Orçamento saudável: "${displayName}" cabe no seu bolso, preserva a reserva e respeita o limite do cartão.`
      : `Healthy budget: "${displayName}" fits your cashflow, preserves your reserve, and stays within card limits.`;
  } else if (totalScore >= 58 && affordability >= 48) {
    verdict = "CAUTIOUS_FIT";
    financeTrafficLight = "YELLOW";
    headline = isPt
      ? `Atenção: "${displayName}" é possível, mas exige cuidado — renda comprometida em ${incomeCommitmentAfterPct}% e uso do cartão em ${creditUtilizationAfterPct}%.`
      : `Caution: "${displayName}" is feasible but tight — income commitment reaches ${incomeCommitmentAfterPct}% and card utilization hits ${creditUtilizationAfterPct}%.`;
  } else {
    verdict = "HOLD_BUDGET_CONSTRAINED";
    financeTrafficLight = "RED";
    headline = isPt
      ? `No limite: orçamento apertado no momento para "${displayName}" — aguarde liberar parcelas ou entrar nova sobra.`
      : `Over limit: budget is too tight now for "${displayName}" — wait for installments to clear or additional surplus.`;
  }

  const paymentMath = computePaymentMath({
    amountBrl: proposedAmountBrl,
    installmentsCount,
    cashDiscountPct,
    creditInterestMonthlyPct,
    cdiAnnualPct: input.cdiAnnualPct,
    canBuy: financeTrafficLight !== "RED",
    lang,
  });

  const checklist: ChecklistItem[] = [
    {
      key: "revolving_debt",
      label: isPt
        ? "Saúde do orçamento & ausência de dívida rotativa"
        : "Budget health & zero revolving debt",
      passed: hasBudgetBaseline && !cashflow.has_revolving_debt && incomeCommitmentAfterPct <= 75,
      impact_points: cashflow.has_revolving_debt ? -55 : 10,
      detail: isPt
        ? `Comprometimento pós-compra: ${incomeCommitmentAfterPct}%.`
        : `Post-purchase income commitment: ${incomeCommitmentAfterPct}%.`,
    },
    {
      key: "emergency_reserve",
      label: isPt
        ? `Reserva protegida (>= ${cashflow.emergency_fund_target_months} meses)`
        : `Protected reserve (>= ${cashflow.emergency_fund_target_months} months)`,
      passed:
        cashflow.liquid_emergency_reserve_brl > 0 &&
        (essentialBase === 0 ||
          (currentReserveMonths >= cashflow.emergency_fund_target_months &&
            reserveMonthsAfter >= cashflow.emergency_fund_target_months)),
      impact_points: currentReserveMonths >= cashflow.emergency_fund_target_months ? 15 : -25,
      detail: isPt
        ? `Cobertura pós-compra: ${reserveMonthsAfter} meses (R$ ${reserveAfterBrl.toFixed(2)}).`
        : `Post-purchase coverage: ${reserveMonthsAfter} months (R$ ${reserveAfterBrl.toFixed(2)}).`,
    },
    {
      key: "liquidity_and_credit",
      label:
        paymentMethod === "credit_installments"
          ? isPt
            ? "Margem de limite de crédito & parcela"
            : "Credit headroom & monthly installment"
          : isPt
            ? "Caixa livre + superávit"
            : "Free checking cash + surplus",
      passed:
        paymentMethod === "credit_installments"
          ? creditLimit > 0 &&
            creditUsedAfter <= creditLimit &&
            creditUtilizationAfterPct <= 55 &&
            monthlyInstallmentBrl <= Math.max(0, surplus)
          : liquidPool >= effectiveCashNet && surplus >= effectiveCashNet * 0.7,
      impact_points: surplus >= outflowToCompare ? 12 : -18,
      detail:
        paymentMethod === "credit_installments"
          ? isPt
            ? `Parcela R$ ${monthlyInstallmentBrl.toFixed(2)} (${installmentsCount}x) · Limite livre R$ ${availableCreditAfterBrl.toFixed(2)}.`
            : `Installment R$ ${monthlyInstallmentBrl.toFixed(2)} (${installmentsCount}x) · Free limit R$ ${availableCreditAfterBrl.toFixed(2)}.`
          : isPt
            ? `PIX R$ ${effectiveCashNet.toFixed(2)} · Caixa livre após: R$ ${availableCashAfterBrl.toFixed(2)}.`
            : `PIX R$ ${effectiveCashNet.toFixed(2)} · Free cash after: R$ ${availableCashAfterBrl.toFixed(2)}.`,
    },
    {
      key: isMarket ? "single_concentration" : "cdi_opportunity_cost",
      label: isMarket
        ? isPt
          ? "Concentração por ativo <= 20%"
          : "Single-asset concentration <= 20%"
        : isPt
          ? "Eficiência PIX vs. Parcelado CDI"
          : "PIX vs. Installments Net CDI",
      passed: isMarket ? postSingleConcentrationPct <= 20 : creditInterestMonthlyPct === 0,
      impact_points: isMarket ? (postSingleConcentrationPct <= 20 ? 8 : -26) : 10,
      detail: isMarket
        ? `${asset.ticker}: ${postSingleConcentrationPct}%`
        : paymentMath.explanation,
    },
    {
      key: "asset_quality",
      label: isMarket
        ? isPt
          ? "Nota de qualidade >= 65/100"
          : "Asset quality score >= 65/100"
        : isPt
          ? "Eficiência financeira >= 65/100"
          : "Financial efficiency >= 65/100",
      passed: assetQuality >= 65,
      impact_points: assetQuality >= 65 ? 10 : -15,
      detail: `${assetQuality}/100`,
    },
  ];

  const estimatedShares =
    isMarket && asset.close_price_brl > 0 ? Math.floor(proposedAmountBrl / asset.close_price_brl) : 1;
  const projectedAnnualDividend = isMarket
    ? round(proposedAmountBrl * (asset.multiples.dy_12m_pct / 100), 2)
    : paymentMath.cdi_saved_brl;

  return {
    ticker: isMarket ? asset.ticker : "ORCAMENTO",
    purchase_type: purchaseType,
    item_name: displayName,
    asset_class: asset.asset_class,
    unit_price_brl: isMarket ? asset.close_price_brl : round(proposedAmountBrl, 2),
    estimated_shares: estimatedShares,
    proposed_amount_brl: round(proposedAmountBrl, 2),
    affordability_score: affordability,
    asset_quality_score: assetQuality,
    portfolio_fit_score: portfolioFit,
    total_buy_score: totalScore,
    verdict,
    verdict_headline: headline,
    finance_traffic_light: financeTrafficLight,
    available_cash_after_brl: availableCashAfterBrl,
    available_credit_after_brl: availableCreditAfterBrl,
    credit_utilization_after_pct: creditUtilizationAfterPct,
    income_commitment_after_pct: incomeCommitmentAfterPct,
    monthly_installment_brl: monthlyInstallmentBrl,
    payment_math: paymentMath,
    analysis_only_notice: isPt
      ? "Simulação informativa de orçamento e mercado para apoiar sua decisão pessoal."
      : "Informational budget and market simulation to support your personal decision.",
    checklist,
    pre_trade_allocation_pct: preAlloc,
    post_trade_allocation_pct: postAlloc,
    projected_annual_dividend_brl: projectedAnnualDividend,
    projected_monthly_dividend_brl: round(projectedAnnualDividend / 12, 2),
    emergency_months_after_trade: reserveMonthsAfter,
  };
}
