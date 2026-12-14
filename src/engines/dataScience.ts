import { clamp, round } from "./math";
import type {
  BudgetEnvelope,
  CashflowEntry,
  CashflowSummary,
  FinancialAccount,
  GoalProjection,
  PortfolioHolding,
  RecurringBill,
  SavingsGoal,
} from "./types";

export interface SankeyNode {
  id: string;
  label: string;
  amountBrl: number;
  sharePct: number;
  color: string;
  column: "left" | "middle" | "right";
}

export interface SankeyLink {
  id: string;
  sourceId: string;
  targetId: string;
  label: string;
  amountBrl: number;
  sharePct: number;
  color: string;
}

export interface CashflowSankeyData {
  totalInflowBrl: number;
  nodes: SankeyNode[];
  links: SankeyLink[];
}

export interface HeatmapDayCell {
  dateIso: string;
  dayLabel: string;
  totalBrl: number;
  entryCount: number;
  intensity: 0 | 1 | 2 | 3 | 4;
  isAnomalyDay: boolean;
  entries: CashflowEntry[];
}

export interface SpendingHeatmapData {
  cells: HeatmapDayCell[];
  maxDailyBrl: number;
  total35dBrl: number;
  weekdayAvgBrl: number;
  weekendAvgBrl: number;
  zeroSpendDays: number;
  anomalyDaysCount: number;
}

export interface MonteCarloWhatIfInput {
  cashflow: CashflowSummary;
  goals: SavingsGoal[];
  monthlySavingsBoostBrl?: number;
  incomeShockPct?: number;
  oneTimePurchaseBrl?: number;
  cdiAnnualPct?: number;
  pathsCount?: number;
  seed?: number;
}

export interface MonteCarloMonthPoint {
  monthOffset: number;
  label: string;
  p10Brl: number;
  p50Brl: number;
  p90Brl: number;
}

export interface MonteCarloRunwayResult {
  months: MonteCarloMonthPoint[];
  reserveFloorBrl: number;
  reserveSurvivalProbPct: number;
  goalTargetProbPct: number;
  p10EndingCashBrl: number;
  p50EndingCashBrl: number;
  p90EndingCashBrl: number;
  pathsRun: number;
}

export interface VarianceCategoryBar {
  category: string;
  currentBrl: number;
  baselineBrl: number;
  deltaBrl: number;
  deltaPct: number;
  isOverBaseline: boolean;
}

export interface AnomalyTransactionFlag {
  entryId: string;
  description: string;
  category: string;
  occurredOn: string;
  amountBrl: number;
  zScore: number;
  medianBrl: number;
  reason: string;
}

export interface VarianceAndAnomaliesData {
  bars: VarianceCategoryBar[];
  anomalies: AnomalyTransactionFlag[];
  totalDeltaBrl: number;
}

export interface NetWorthPoint {
  monthKey: string;
  label: string;
  assetsBrl: number;
  debtBrl: number;
  netWorthBrl: number;
}

export interface FiveFactorHealthScore {
  liquidity: number;
  velocity: number;
  leverage: number;
  momentum: number;
  diversification: number;
  overallScore: number;
  netWorthSeries: NetWorthPoint[];
}

export interface MoneyLeakItem {
  id: string;
  kind: "subscription_creep" | "micro_leak" | "card_pressure" | "budget_overrun" | "payday_spike";
  title: string;
  detail: string;
  monthlyImpactBrl: number;
  severity: "HIGH" | "MEDIUM" | "LOW";
}

export interface PlaybookActionItem {
  id: string;
  title: string;
  estimatedMonthlySavingsBrl: number;
  confidencePct: number;
}

export interface MoneyLeaksAndPlaybookData {
  topLeaks: MoneyLeakItem[];
  topPlaybookActions: PlaybookActionItem[];
  totalRecoverableMonthlyBrl: number;
  weeklyBriefingEn: string;
  weeklyBriefingPt: string;
  audioScriptEn: string;
  audioScriptPt: string;
}

function monthKeyOffset(base: Date, deltaMonths: number): string {
  const dt = new Date(base.getFullYear(), base.getMonth() + deltaMonths, 1);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}`;
}

export function buildCashflowSankey(
  entries: CashflowEntry[],
  cashflow: CashflowSummary,
  bills: RecurringBill[] = []
): CashflowSankeyData {
  const activeMonth =
    entries[0]?.competence_month || new Date().toISOString().slice(0, 7);
  const monthEntries = entries.filter((e) => e.competence_month === activeMonth);
  const scoped = monthEntries.length > 0 ? monthEntries : entries;

  const expByCat = new Map<string, { amount: number; isEssential: boolean }>();
  let totalRecordedOut = 0;
  for (const e of scoped) {
    if (e.entry_type !== "expense") continue;
    const cat = e.category.trim() || "Outros";
    const prev = expByCat.get(cat) ?? { amount: 0, isEssential: e.is_essential };
    prev.amount += e.amount_brl;
    expByCat.set(cat, prev);
    totalRecordedOut += e.amount_brl;
  }

  const billBurn = bills
    .filter((b) => b.is_active && b.entry_type === "expense")
    .reduce((s, b) => s + b.amount_brl * (b.cadence === "weekly" ? 4.333 : b.cadence === "yearly" ? 1 / 12 : 1), 0);

  const installmentsBrl = round(cashflow.monthly_existing_installments_brl ?? 0, 2);
  const totalInflowBrl = round(
    Math.max(cashflow.monthly_income_brl, totalRecordedOut + installmentsBrl, billBurn),
    2
  );

  if (totalInflowBrl <= 0) {
    return { totalInflowBrl: 0, nodes: [], links: [] };
  }

  const topCategories = Array.from(expByCat.entries())
    .sort((a, b) => b[1].amount - a[1].amount)
    .slice(0, 4);

  const knownCatSum = topCategories.reduce((s, [, v]) => s + v.amount, 0);
  const otherExpenseBrl = Math.max(0, round(totalRecordedOut - knownCatSum, 2));
  const totalOutflow = knownCatSum + otherExpenseBrl + installmentsBrl;
  const surplusBrl = Math.max(0, round(totalInflowBrl - totalOutflow, 2));

  const palette = ["#10B981", "#06B6D4", "#F59E0B", "#A78BFA", "#64748B"];
  const nodes: SankeyNode[] = [
    {
      id: "inflow",
      label: "Renda / Entradas",
      amountBrl: totalInflowBrl,
      sharePct: 100,
      color: "#10B981",
      column: "left",
    },
  ];
  const links: SankeyLink[] = [];

  topCategories.forEach(([cat, data], idx) => {
    const share = round((data.amount / totalInflowBrl) * 100, 1);
    const color = data.isEssential ? "#06B6D4" : palette[(idx + 2) % palette.length];
    const id = `cat-${cat}`;
    nodes.push({
      id,
      label: cat,
      amountBrl: round(data.amount, 2),
      sharePct: share,
      color,
      column: "right",
    });
    links.push({
      id: `link-${id}`,
      sourceId: "inflow",
      targetId: id,
      label: cat,
      amountBrl: round(data.amount, 2),
      sharePct: share,
      color,
    });
  });

  if (otherExpenseBrl > 0) {
    const share = round((otherExpenseBrl / totalInflowBrl) * 100, 1);
    nodes.push({
      id: "other-exp",
      label: "Outras Despesas",
      amountBrl: otherExpenseBrl,
      sharePct: share,
      color: "#64748B",
      column: "right",
    });
    links.push({
      id: "link-other-exp",
      sourceId: "inflow",
      targetId: "other-exp",
      label: "Outras Despesas",
      amountBrl: otherExpenseBrl,
      sharePct: share,
      color: "#64748B",
    });
  }

  if (installmentsBrl > 0) {
    const share = round((installmentsBrl / totalInflowBrl) * 100, 1);
    nodes.push({
      id: "installments",
      label: "Parcelas Cartão",
      amountBrl: installmentsBrl,
      sharePct: share,
      color: "#F43F5E",
      column: "right",
    });
    links.push({
      id: "link-installments",
      sourceId: "inflow",
      targetId: "installments",
      label: "Parcelas Cartão",
      amountBrl: installmentsBrl,
      sharePct: share,
      color: "#F43F5E",
    });
  }

  if (surplusBrl > 0) {
    const share = round((surplusBrl / totalInflowBrl) * 100, 1);
    nodes.push({
      id: "surplus",
      label: "Sobra / Reserva",
      amountBrl: surplusBrl,
      sharePct: share,
      color: "#10B981",
      column: "right",
    });
    links.push({
      id: "link-surplus",
      sourceId: "inflow",
      targetId: "surplus",
      label: "Sobra / Reserva",
      amountBrl: surplusBrl,
      sharePct: share,
      color: "#10B981",
    });
  }

  return { totalInflowBrl, nodes, links };
}

export function buildSpendingHeatmap(
  entries: CashflowEntry[],
  referenceDate: Date = new Date()
): SpendingHeatmapData {
  const byDay = new Map<string, CashflowEntry[]>();
  for (const e of entries) {
    if (e.entry_type !== "expense") continue;
    const key = e.occurred_on.slice(0, 10);
    const list = byDay.get(key) ?? [];
    list.push(e);
    byDay.set(key, list);
  }

  const endMid = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  );
  const rawCells: Array<{ dateIso: string; dayLabel: string; entries: CashflowEntry[]; totalBrl: number; isWeekend: boolean }> = [];

  for (let offset = 34; offset >= 0; offset -= 1) {
    const d = new Date(endMid.getTime() - offset * 86_400_000);
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const dayEntries = byDay.get(iso) ?? [];
    const totalBrl = round(dayEntries.reduce((s, e) => s + e.amount_brl, 0), 2);
    const day = d.getDay();
    rawCells.push({
      dateIso: iso,
      dayLabel: String(d.getDate()),
      entries: dayEntries,
      totalBrl,
      isWeekend: day === 0 || day === 6,
    });
  }

  const nonZeroTotals = rawCells.map((c) => c.totalBrl).filter((v) => v > 0).sort((a, b) => a - b);
  const maxDailyBrl = round(nonZeroTotals[nonZeroTotals.length - 1] ?? 0, 2);
  const medianNonZero =
    nonZeroTotals.length > 0 ? nonZeroTotals[Math.floor(nonZeroTotals.length / 2)] : 0;

  let weekdaySum = 0;
  let weekdayCount = 0;
  let weekendSum = 0;
  let weekendCount = 0;
  let zeroSpendDays = 0;
  let anomalyDaysCount = 0;

  const cells: HeatmapDayCell[] = rawCells.map((rc) => {
    if (rc.totalBrl <= 0) zeroSpendDays += 1;
    if (rc.isWeekend) {
      weekendSum += rc.totalBrl;
      weekendCount += 1;
    } else {
      weekdaySum += rc.totalBrl;
      weekdayCount += 1;
    }

    const ratio = maxDailyBrl > 0 ? rc.totalBrl / maxDailyBrl : 0;
    const intensity: 0 | 1 | 2 | 3 | 4 =
      rc.totalBrl <= 0
        ? 0
        : ratio < 0.25
          ? 1
          : ratio < 0.5
            ? 2
            : ratio < 0.78
              ? 3
              : 4;
    const isAnomalyDay = medianNonZero > 0 && rc.totalBrl >= medianNonZero * 2.5;
    if (isAnomalyDay) anomalyDaysCount += 1;

    return {
      dateIso: rc.dateIso,
      dayLabel: rc.dayLabel,
      totalBrl: rc.totalBrl,
      entryCount: rc.entries.length,
      intensity,
      isAnomalyDay,
      entries: rc.entries,
    };
  });

  return {
    cells,
    maxDailyBrl,
    total35dBrl: round(rawCells.reduce((s, c) => s + c.totalBrl, 0), 2),
    weekdayAvgBrl: weekdayCount > 0 ? round(weekdaySum / weekdayCount, 2) : 0,
    weekendAvgBrl: weekendCount > 0 ? round(weekendSum / weekendCount, 2) : 0,
    zeroSpendDays,
    anomalyDaysCount,
  };
}

function createMulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = clamp((p / 100) * (sorted.length - 1), 0, sorted.length - 1);
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  const frac = idx - lo;
  return round(sorted[lo] * (1 - frac) + sorted[hi] * frac, 2);
}

/**
 * Deterministic 12-month Monte Carlo cashflow & reserve simulator with What-If levers.
 */
export function runMonteCarloRunway(input: MonteCarloWhatIfInput): MonteCarloRunwayResult {
  const pathsRun = Math.max(50, Math.min(2000, Math.round(input.pathsCount ?? 500)));
  const cf = input.cashflow;
  const cdiAnnual = input.cdiAnnualPct && input.cdiAnnualPct > 0 ? input.cdiAnnualPct : 11.15;
  const netMonthlyYield = (1 + (cdiAnnual * 0.825) / 100) ** (1 / 12) - 1;

  const shockedIncome = Math.max(0, cf.monthly_income_brl * (1 + (input.incomeShockPct ?? 0) / 100));
  const baseExpenses =
    cf.monthly_essential_expenses_brl +
    cf.monthly_lifestyle_expenses_brl +
    (cf.monthly_existing_installments_brl ?? 0);
  const baseSurplus = shockedIncome - baseExpenses + (input.monthlySavingsBoostBrl ?? 0);

  const initialLiquid = Math.max(
    0,
    (cf.available_checking_cash_brl ?? 0) + cf.liquid_emergency_reserve_brl - (input.oneTimePurchaseBrl ?? 0)
  );
  const reserveFloor = round(cf.monthly_essential_expenses_brl * cf.emergency_fund_target_months, 2);

  // Expense volatility proportional to lifestyle spend + 8% income variability
  const monthlySigma = Math.max(
    120,
    cf.monthly_lifestyle_expenses_brl * 0.22 + shockedIncome * 0.06
  );

  const rand = createMulberry32(input.seed ?? 20261206);
  const monthlyBuckets: number[][] = Array.from({ length: 12 }, () => []);
  let survivedReserveCount = 0;

  for (let p = 0; p < pathsRun; p += 1) {
    let cash = initialLiquid;
    let touchedFloor = false;
    for (let m = 0; m < 12; m += 1) {
      const u1 = Math.max(1e-7, rand());
      const u2 = rand();
      const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
      const installmentRelief = (cf.monthly_existing_installments_brl ?? 0) * Math.min(0.45, m * 0.05);
      const stepSurplus = baseSurplus + installmentRelief + z * monthlySigma;
      cash = Math.max(0, cash * (1 + netMonthlyYield) + stepSurplus);
      if (reserveFloor > 0 && cash < reserveFloor) touchedFloor = true;
      monthlyBuckets[m].push(cash);
    }
    if (!touchedFloor) survivedReserveCount += 1;
  }

  const months: MonteCarloMonthPoint[] = monthlyBuckets.map((arr, idx) => {
    const sorted = [...arr].sort((a, b) => a - b);
    return {
      monthOffset: idx + 1,
      label: `M+${idx + 1}`,
      p10Brl: percentile(sorted, 10),
      p50Brl: percentile(sorted, 50),
      p90Brl: percentile(sorted, 90),
    };
  });

  const lastBucket = [...monthlyBuckets[11]].sort((a, b) => a - b);
  const primaryGoalTarget =
    input.goals.length > 0
      ? input.goals.reduce((s, g) => s + Math.max(0, g.target_amount_brl - g.current_amount_brl), 0)
      : reserveFloor;
  const targetThreshold = initialLiquid + Math.max(0, primaryGoalTarget - cf.liquid_emergency_reserve_brl);
  const goalHitCount = lastBucket.filter((v) => v >= targetThreshold).length;

  return {
    months,
    reserveFloorBrl: reserveFloor,
    reserveSurvivalProbPct: round((survivedReserveCount / pathsRun) * 100, 1),
    goalTargetProbPct: round((goalHitCount / pathsRun) * 100, 1),
    p10EndingCashBrl: months[11]?.p10Brl ?? 0,
    p50EndingCashBrl: months[11]?.p50Brl ?? 0,
    p90EndingCashBrl: months[11]?.p90Brl ?? 0,
    pathsRun,
  };
}

export function computeVarianceWaterfallAndAnomalies(
  entries: CashflowEntry[],
  competenceMonth: string = new Date().toISOString().slice(0, 7)
): VarianceAndAnomaliesData {
  const currentByCat = new Map<string, number>();
  const priorByCatMonth = new Map<string, Map<string, number>>();
  const amountsByCat = new Map<string, number[]>();
  const expenses = entries.filter((e) => e.entry_type === "expense");

  for (const e of expenses) {
    const cat = e.category.trim() || "Outros";
    const arr = amountsByCat.get(cat) ?? [];
    arr.push(e.amount_brl);
    amountsByCat.set(cat, arr);

    if (e.competence_month === competenceMonth) {
      currentByCat.set(cat, (currentByCat.get(cat) ?? 0) + e.amount_brl);
    } else if (e.competence_month < competenceMonth) {
      const mMap = priorByCatMonth.get(cat) ?? new Map<string, number>();
      mMap.set(e.competence_month, (mMap.get(e.competence_month) ?? 0) + e.amount_brl);
      priorByCatMonth.set(cat, mMap);
    }
  }

  const allCats = Array.from(new Set([...currentByCat.keys(), ...priorByCatMonth.keys()]));
  const bars: VarianceCategoryBar[] = allCats
    .map((cat) => {
      const curr = round(currentByCat.get(cat) ?? 0, 2);
      const priors = Array.from(priorByCatMonth.get(cat)?.values() ?? []);
      const baseline =
        priors.length > 0 ? round(priors.reduce((s, v) => s + v, 0) / priors.length, 2) : curr;
      const deltaBrl = round(curr - baseline, 2);
      const deltaPct = baseline > 0 ? round((deltaBrl / baseline) * 100, 1) : 0;
      return {
        category: cat,
        currentBrl: curr,
        baselineBrl: baseline,
        deltaBrl,
        deltaPct,
        isOverBaseline: deltaBrl > 0,
      };
    })
    .sort((a, b) => Math.abs(b.deltaBrl) - Math.abs(a.deltaBrl))
    .slice(0, 6);

  // Robust Modified Z-score using MAD per category
  const anomalies: AnomalyTransactionFlag[] = [];
  for (const e of expenses) {
    const cat = e.category.trim() || "Outros";
    const vals = [...(amountsByCat.get(cat) ?? [])].sort((a, b) => a - b);
    if (vals.length < 3) continue;
    const median = vals[Math.floor(vals.length / 2)];
    const absDevs = vals.map((v) => Math.abs(v - median)).sort((a, b) => a - b);
    const mad = Math.max(1, absDevs[Math.floor(absDevs.length / 2)]);
    const modZ = round((0.6745 * (e.amount_brl - median)) / mad, 2);
    if (modZ >= 2.5 && e.amount_brl > median * 1.6) {
      anomalies.push({
        entryId: e.id,
        description: e.description,
        category: cat,
        occurredOn: e.occurred_on,
        amountBrl: round(e.amount_brl, 2),
        zScore: modZ,
        medianBrl: round(median, 2),
        reason: `Modified Z=${modZ} vs median R$ ${median.toFixed(0)} in ${cat}`,
      });
    }
  }
  anomalies.sort((a, b) => b.zScore - a.zScore);

  return {
    bars,
    anomalies: anomalies.slice(0, 8),
    totalDeltaBrl: round(bars.reduce((s, b) => s + b.deltaBrl, 0), 2),
  };
}

export function computeFinancialHealthAndNetWorth(params: {
  cashflow: CashflowSummary;
  accounts: FinancialAccount[];
  entries: CashflowEntry[];
  holdings: PortfolioHolding[];
  budgetEnvelopes: BudgetEnvelope[];
  now?: Date;
}): FiveFactorHealthScore {
  const { cashflow, entries, holdings, now = new Date() } = params;
  const essential = Math.max(1, cashflow.monthly_essential_expenses_brl);
  const reserveMonths = cashflow.liquid_emergency_reserve_brl / essential;
  const liquidity = Math.round(clamp((reserveMonths / Math.max(1, cashflow.emergency_fund_target_months)) * 100, 0, 100));

  const income = Math.max(1, cashflow.monthly_income_brl);
  const burnRatio = (cashflow.monthly_essential_expenses_brl + cashflow.monthly_lifestyle_expenses_brl) / income;
  const velocity = cashflow.monthly_income_brl <= 0 ? 0 : Math.round(clamp((1.15 - burnRatio) * 115, 0, 100));

  const cardUtil =
    (cashflow.credit_card_limit_brl ?? 0) > 0
      ? ((cashflow.credit_card_used_brl ?? 0) / Math.max(1, cashflow.credit_card_limit_brl ?? 1)) * 100
      : 0;
  const dtiPct =
    income > 0 ? ((cashflow.monthly_existing_installments_brl ?? 0) / income) * 100 : 0;
  const leverage = cashflow.has_revolving_debt
    ? 10
    : Math.round(clamp(100 - cardUtil * 0.65 - dtiPct * 1.1, 0, 100));

  const savingsRate = income > 0 ? (cashflow.monthly_investable_surplus_brl / income) * 100 : 0;
  const momentum = Math.round(clamp(savingsRate * 4.2, 0, 100));

  const classSet = new Set(holdings.map((h) => h.asset_class));
  const portfolioVal = holdings.reduce((s, h) => s + Math.max(0, h.quantity * h.current_price_brl), 0);
  const diversification =
    portfolioVal <= 0
      ? Math.min(40, Math.round(liquidity * 0.4))
      : Math.round(clamp(25 + classSet.size * 15 + Math.min(30, holdings.length * 4), 0, 100));

  const overallScore = Math.round(
    liquidity * 0.25 + velocity * 0.2 + leverage * 0.25 + momentum * 0.15 + diversification * 0.15
  );

  // Build 6-month historical trajectory ending at current snapshot
  const currentAssets = round(
    (cashflow.available_checking_cash_brl ?? 0) + cashflow.liquid_emergency_reserve_brl + portfolioVal,
    2
  );
  const currentDebt = round(cashflow.credit_card_used_brl ?? 0, 2);

  const netByMonth = new Map<string, number>();
  for (const e of entries) {
    const delta = e.entry_type === "income" ? e.amount_brl : -e.amount_brl;
    netByMonth.set(e.competence_month, (netByMonth.get(e.competence_month) ?? 0) + delta);
  }

  const netWorthSeries: NetWorthPoint[] = [];
  let rollingAssets = currentAssets;
  for (let offset = 0; offset >= -5; offset -= 1) {
    const mk = monthKeyOffset(now, offset);
    const label = mk.slice(5) + "/" + mk.slice(2, 4);
    const nw = round(rollingAssets - (offset === 0 ? currentDebt : 0), 2);
    netWorthSeries.unshift({
      monthKey: mk,
      label,
      assetsBrl: round(rollingAssets, 2),
      debtBrl: offset === 0 ? currentDebt : 0,
      netWorthBrl: Math.max(0, nw),
    });
    const monthFlow = netByMonth.get(mk) ?? cashflow.monthly_investable_surplus_brl;
    rollingAssets = Math.max(0, rollingAssets - Math.max(-rollingAssets * 0.2, monthFlow));
  }

  return {
    liquidity,
    velocity,
    leverage,
    momentum,
    diversification,
    overallScore,
    netWorthSeries,
  };
}

export function detectMoneyLeaksAndPlaybook(params: {
  entries: CashflowEntry[];
  bills: RecurringBill[];
  cashflow: CashflowSummary;
  envelopes: BudgetEnvelope[];
}): MoneyLeaksAndPlaybookData {
  const { entries, cashflow, envelopes } = params;
  const leaks: MoneyLeakItem[] = [];

  // 1. Subscription creep: same merchant rising > 8% across months
  const byMerchantMonth = new Map<string, Map<string, number>>();
  for (const e of entries) {
    if (e.entry_type !== "expense") continue;
    const key = e.description.trim().toLowerCase().slice(0, 28);
    if (!key) continue;
    const mMap = byMerchantMonth.get(key) ?? new Map<string, number>();
    mMap.set(e.competence_month, (mMap.get(e.competence_month) ?? 0) + e.amount_brl);
    byMerchantMonth.set(key, mMap);
  }

  for (const [desc, mMap] of byMerchantMonth.entries()) {
    const months = Array.from(mMap.entries()).sort((a, b) => a[0].localeCompare(b[0]));
    if (months.length >= 2) {
      const prevAmt = months[months.length - 2][1];
      const currAmt = months[months.length - 1][1];
      if (prevAmt > 10 && currAmt > prevAmt * 1.08) {
        const diff = round(currAmt - prevAmt, 2);
        leaks.push({
          id: `creep-${desc}`,
          kind: "subscription_creep",
          title: `Creep: ${desc}`,
          detail: `R$ ${prevAmt.toFixed(0)} → R$ ${currAmt.toFixed(0)} (+${Math.round(((currAmt - prevAmt) / prevAmt) * 100)}%)`,
          monthlyImpactBrl: diff,
          severity: diff > 80 ? "HIGH" : "MEDIUM",
        });
      }
    }
  }

  // 2. Micro-leak stacking (lifestyle txns <= R$ 80 occurring >= 4 times in current month)
  const latestMonth = entries[0]?.competence_month || new Date().toISOString().slice(0, 7);
  const microGroups = new Map<string, { count: number; total: number }>();
  for (const e of entries) {
    if (e.entry_type !== "expense" || e.is_essential || e.competence_month !== latestMonth) continue;
    if (e.amount_brl > 95) continue;
    const cat = e.category;
    const prev = microGroups.get(cat) ?? { count: 0, total: 0 };
    prev.count += 1;
    prev.total += e.amount_brl;
    microGroups.set(cat, prev);
  }
  for (const [cat, stats] of microGroups.entries()) {
    if (stats.count >= 4) {
      leaks.push({
        id: `micro-${cat}`,
        kind: "micro_leak",
        title: `Micro-gastos: ${cat}`,
        detail: `${stats.count}x lançamentos pequenos totalizando R$ ${stats.total.toFixed(0)}`,
        monthlyImpactBrl: round(stats.total * 0.35, 2),
        severity: stats.total > 350 ? "HIGH" : "MEDIUM",
      });
    }
  }

  // 3. Card utilization pressure
  const limit = cashflow.credit_card_limit_brl ?? 0;
  const used = cashflow.credit_card_used_brl ?? 0;
  if (limit > 0 && used / limit > 0.65) {
    leaks.push({
      id: "card-pressure",
      kind: "card_pressure",
      title: "Uso elevado de cartão",
      detail: `${Math.round((used / limit) * 100)}% do limite comprometido`,
      monthlyImpactBrl: round(used * 0.15, 2),
      severity: used / limit > 0.85 ? "HIGH" : "MEDIUM",
    });
  }

  // 4. Budget envelope overrun check
  for (const env of envelopes) {
    const spent = entries
      .filter((e) => e.entry_type === "expense" && e.competence_month === latestMonth && e.category.toLowerCase() === env.category.toLowerCase())
      .reduce((s, e) => s + e.amount_brl, 0);
    if (spent > env.monthly_limit_brl && env.monthly_limit_brl > 0) {
      leaks.push({
        id: `over-${env.id}`,
        kind: "budget_overrun",
        title: `Estouro: ${env.category}`,
        detail: `R$ ${spent.toFixed(0)} vs teto R$ ${env.monthly_limit_brl.toFixed(0)}`,
        monthlyImpactBrl: round(spent - env.monthly_limit_brl, 2),
        severity: "HIGH",
      });
    }
  }

  const topLeaks = leaks.sort((a, b) => b.monthlyImpactBrl - a.monthlyImpactBrl).slice(0, 5);
  const topPlaybookActions: PlaybookActionItem[] = topLeaks.slice(0, 3).map((lk, idx) => ({
    id: `act-${lk.id}`,
    title:
      lk.kind === "card_pressure"
        ? `Pausar novas compras parceladas até uso cair abaixo de 45%`
        : lk.kind === "budget_overrun"
          ? `Redirecionar teto e congelar gastos em ${lk.title.replace("Estouro: ", "")}`
          : `Auditar ${lk.title.replace(/^(Creep: |Micro-gastos: )/, "")} para recuperar caixa`,
    estimatedMonthlySavingsBrl: lk.monthlyImpactBrl,
    confidencePct: idx === 0 ? 88 : 76,
  }));

  const totalRecoverableMonthlyBrl = round(
    topPlaybookActions.reduce((s, a) => s + a.estimatedMonthlySavingsBrl, 0),
    2
  );

  const surplus = round(cashflow.monthly_investable_surplus_brl, 2);
  const weeklyBriefingEn =
    entries.length === 0
      ? "Vault initialized at R$ 0.00. Log or import expenses to unlock your local Data & AI CFO briefing."
      : topLeaks.length > 0
        ? `Monthly surplus is R$ ${surplus.toFixed(2)}. Primary leak: ${topLeaks[0].title} (~R$ ${topLeaks[0].monthlyImpactBrl.toFixed(0)}/mo recoverable).`
        : `Healthy cashflow cadence with R$ ${surplus.toFixed(2)} monthly surplus and zero major spending leaks detected.`;

  const weeklyBriefingPt =
    entries.length === 0
      ? "Cofre em R$ 0,00. Registre ou importe lançamentos para ativar o briefing semanal de Dados & IA."
      : topLeaks.length > 0
        ? `Sobra mensal em R$ ${surplus.toFixed(2)}. Principal vazamento: ${topLeaks[0].title} (potencial +R$ ${topLeaks[0].monthlyImpactBrl.toFixed(0)}/mês).`
        : `Fluxo equilibrado com sobra de R$ ${surplus.toFixed(2)}/mês e nenhum vazamento relevante detectado.`;

  return {
    topLeaks,
    topPlaybookActions,
    totalRecoverableMonthlyBrl,
    weeklyBriefingEn,
    weeklyBriefingPt,
    audioScriptEn: weeklyBriefingEn,
    audioScriptPt: weeklyBriefingPt,
  };
}
