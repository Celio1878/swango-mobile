import { clamp, round } from "./math";
import type {
  BudgetEnvelope,
  CashflowEntry,
  CashflowSummary,
  CreditCardCycleSummary,
  EnvelopeEvaluation,
  EnvelopePaceStatus,
  FinancialAccount,
  FinanceTrafficLight,
  GoalProjection,
  MacroBenchmarks,
  MonthlyRunwayProjection,
  RecurringBill,
  RecurringCandidate,
  SavingsGoal,
  UpcomingBillItem,
} from "./types";

function daysInMonth(year: number, monthIndex0: number): number {
  return new Date(year, monthIndex0 + 1, 0).getDate();
}

function clampDay(year: number, monthIndex0: number, day: number): number {
  return Math.max(1, Math.min(daysInMonth(year, monthIndex0), Math.round(day)));
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

export function rollUpAccounts(accounts: FinancialAccount[]): {
  availableCheckingCashBrl: number;
  liquidReserveBrl: number;
  creditCardLimitBrl: number;
  creditCardUsedBrl: number;
  hasRevolvingDebt: boolean;
  brokerageCashBrl: number;
} {
  let availableCheckingCashBrl = 0;
  let liquidReserveBrl = 0;
  let creditCardLimitBrl = 0;
  let creditCardUsedBrl = 0;
  let hasRevolvingDebt = false;
  let brokerageCashBrl = 0;

  for (const acc of accounts) {
    if (acc.archived_at) continue;
    if (acc.has_revolving_debt) hasRevolvingDebt = true;

    if (acc.account_type === "credit_card") {
      creditCardLimitBrl += Math.max(0, acc.credit_limit_brl);
      creditCardUsedBrl += Math.max(0, Math.abs(acc.balance_brl));
    } else if (acc.account_type === "emergency_reserve" || acc.is_liquid_reserve) {
      liquidReserveBrl += Math.max(0, acc.balance_brl);
    } else if (acc.account_type === "brokerage") {
      brokerageCashBrl += Math.max(0, acc.balance_brl);
    } else {
      availableCheckingCashBrl += Math.max(0, acc.balance_brl);
    }
  }

  return {
    availableCheckingCashBrl: round(availableCheckingCashBrl, 2),
    liquidReserveBrl: round(liquidReserveBrl, 2),
    creditCardLimitBrl: round(creditCardLimitBrl, 2),
    creditCardUsedBrl: round(creditCardUsedBrl, 2),
    hasRevolvingDebt,
    brokerageCashBrl: round(brokerageCashBrl, 2),
  };
}

export function computeCreditCardCycle(
  account: FinancialAccount,
  entries: CashflowEntry[] = [],
  today: Date = new Date()
): CreditCardCycleSummary {
  const closingDay = Math.max(1, Math.min(31, account.closing_day ?? 20));
  const dueDay = Math.max(1, Math.min(31, account.due_day ?? 28));
  const bestPurchaseDay = closingDay >= 28 ? 1 : closingDay + 1;

  const y = today.getFullYear();
  const m = today.getMonth();
  const d = today.getDate();

  const closeThisMonth = new Date(y, m, clampDay(y, m, closingDay));
  let nextClose = closeThisMonth;
  let prevClose = new Date(y, m - 1, clampDay(y, m - 1, closingDay));
  if (d > closingDay) {
    prevClose = closeThisMonth;
    nextClose = new Date(y, m + 1, clampDay(y, m + 1, closingDay));
  }

  const dueThisMonth = new Date(y, m, clampDay(y, m, dueDay));
  let nextDue = dueThisMonth;
  if (d > dueDay) {
    nextDue = new Date(y, m + 1, clampDay(y, m + 1, dueDay));
  }

  const startMs = today.getTime();
  const daysUntilClose = Math.max(
    0,
    Math.ceil((nextClose.getTime() - startMs) / 86_400_000)
  );
  const daysUntilDue = Math.max(
    0,
    Math.ceil((nextDue.getTime() - startMs) / 86_400_000)
  );

  const prevCloseIso = `${prevClose.getFullYear()}-${pad2(prevClose.getMonth() + 1)}-${pad2(prevClose.getDate())}`;
  const nextCloseIso = `${nextClose.getFullYear()}-${pad2(nextClose.getMonth() + 1)}-${pad2(nextClose.getDate())}`;

  const cycleSpendFromEntries = entries
    .filter(
      (e) =>
        e.account_id === account.id &&
        e.entry_type === "expense" &&
        e.occurred_on > prevCloseIso &&
        e.occurred_on <= nextCloseIso
    )
    .reduce((sum, e) => sum + e.amount_brl, 0);

  const usedBrl = round(Math.max(Math.abs(account.balance_brl), cycleSpendFromEntries), 2);
  const limitBrl = round(Math.max(0, account.credit_limit_brl), 2);
  const availableBrl = round(Math.max(0, limitBrl - usedBrl), 2);
  const utilizationPct = limitBrl > 0 ? round((usedBrl / limitBrl) * 100, 1) : 0;

  return {
    account_id: account.id,
    account_name: account.name,
    institution: account.institution,
    credit_limit_brl: limitBrl,
    used_brl: usedBrl,
    available_brl: availableBrl,
    utilization_pct: utilizationPct,
    closing_day: closingDay,
    due_day: dueDay,
    best_purchase_day: bestPurchaseDay,
    days_until_close: daysUntilClose,
    days_until_due: daysUntilDue,
    cycle_label: `${pad2(prevClose.getDate())}/${pad2(prevClose.getMonth() + 1)} → ${pad2(nextClose.getDate())}/${pad2(nextClose.getMonth() + 1)}`,
    has_revolving_debt: account.has_revolving_debt,
  };
}

export function evaluateBudgetEnvelopes(
  envelopes: BudgetEnvelope[],
  entries: CashflowEntry[],
  competenceMonth: string,
  today: Date = new Date()
): EnvelopeEvaluation[] {
  const [yrStr, moStr] = competenceMonth.split("-");
  const yr = Number.parseInt(yrStr, 10) || today.getFullYear();
  const moIdx = (Number.parseInt(moStr, 10) || today.getMonth() + 1) - 1;
  const totalDays = daysInMonth(yr, moIdx);
  const currentMonthKey = `${today.getFullYear()}-${pad2(today.getMonth() + 1)}`;
  const elapsedDays =
    competenceMonth < currentMonthKey
      ? totalDays
      : competenceMonth > currentMonthKey
        ? 1
        : Math.max(1, today.getDate());
  const monthElapsedPct = round((elapsedDays / totalDays) * 100, 1);

  const spendByCat = new Map<string, number>();
  for (const e of entries) {
    if (e.entry_type !== "expense") continue;
    if (e.competence_month !== competenceMonth) continue;
    const key = e.category.trim().toLowerCase();
    spendByCat.set(key, (spendByCat.get(key) ?? 0) + e.amount_brl);
  }

  return envelopes.map((env) => {
    const spent = round(spendByCat.get(env.category.trim().toLowerCase()) ?? 0, 2);
    const limit = Math.max(0.01, env.monthly_limit_brl);
    const remaining = round(env.monthly_limit_brl - spent, 2);
    const spentPct = round((spent / limit) * 100, 1);
    const paceRatio = round(monthElapsedPct > 0 ? spentPct / monthElapsedPct : 0, 2);

    let status: EnvelopePaceStatus = "ON_TRACK";
    if (spentPct >= 100 || paceRatio > 1.25) {
      status = "OVER_BUDGET";
    } else if (spentPct >= 80 || paceRatio > 1.05) {
      status = "WATCH";
    }

    return {
      envelope: env,
      spent_brl: spent,
      remaining_brl: remaining,
      spent_pct: spentPct,
      month_elapsed_pct: monthElapsedPct,
      pace_ratio: paceRatio,
      status,
    };
  });
}

export function computeUpcomingBills(
  bills: RecurringBill[],
  today: Date = new Date(),
  horizonDays = 30
): UpcomingBillItem[] {
  const y = today.getFullYear();
  const m = today.getMonth();
  const currentMonthKey = `${y}-${pad2(m + 1)}`;
  const todayMid = new Date(y, m, today.getDate()).getTime();

  const items: UpcomingBillItem[] = [];
  for (const bill of bills) {
    if (!bill.is_active) continue;
    const isPaid = bill.last_paid_month === currentMonthKey;
    const clampedDue = clampDay(y, m, bill.due_day);
    let dueDate = new Date(y, m, clampedDue);
    let diffDays = Math.round((dueDate.getTime() - todayMid) / 86_400_000);

    // If paid this month, project next month's due date for timeline awareness
    if (isPaid && bill.cadence === "monthly") {
      const nextDue = clampDay(y, m + 1, bill.due_day);
      dueDate = new Date(y, m + 1, nextDue);
      diffDays = Math.round((dueDate.getTime() - todayMid) / 86_400_000);
    }

    if (diffDays > horizonDays && !(!isPaid && diffDays < 0)) continue;

    const dueIso = `${dueDate.getFullYear()}-${pad2(dueDate.getMonth() + 1)}-${pad2(dueDate.getDate())}`;
    items.push({
      bill,
      due_date_iso: dueIso,
      days_until_due: diffDays,
      is_paid_this_month: isPaid,
      is_overdue: !isPaid && diffDays < 0,
      is_due_soon: !isPaid && diffDays >= 0 && diffDays <= Math.max(3, bill.auto_remind_days),
    });
  }

  return items.sort((a, b) => a.days_until_due - b.days_until_due);
}

export function computeRecurringBurnSummary(bills: RecurringBill[]): {
  monthlyExpenseBurnBrl: number;
  annualExpenseBurnBrl: number;
  monthlyIncomeBrl: number;
  activeCount: number;
} {
  let monthlyExp = 0;
  let monthlyInc = 0;
  let activeCount = 0;

  for (const b of bills) {
    if (!b.is_active) continue;
    activeCount += 1;
    const factor =
      b.cadence === "weekly" ? 4.3333 : b.cadence === "yearly" ? 1 / 12 : 1;
    const monthlyVal = b.amount_brl * factor;
    if (b.entry_type === "income") monthlyInc += monthlyVal;
    else monthlyExp += monthlyVal;
  }

  return {
    monthlyExpenseBurnBrl: round(monthlyExp, 2),
    annualExpenseBurnBrl: round(monthlyExp * 12, 2),
    monthlyIncomeBrl: round(monthlyInc, 2),
    activeCount,
  };
}

export function detectRecurringCandidates(
  entries: CashflowEntry[],
  existingBills: RecurringBill[] = []
): RecurringCandidate[] {
  const existingNames = new Set(existingBills.map((b) => b.title.trim().toLowerCase()));
  const groups = new Map<
    string,
    { rawDesc: string; cat: string; amounts: number[]; days: number[]; months: Set<string>; isEssential: boolean }
  >();

  for (const e of entries) {
    if (e.entry_type !== "expense") continue;
    const norm = e.description
      .toLowerCase()
      .replace(/\d{1,2}\/\d{1,2}/g, "")
      .replace(/[^a-zà-ÿ\s]/gi, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (norm.length < 3 || existingNames.has(norm)) continue;

    const bucket = groups.get(norm) ?? {
      rawDesc: e.description.trim(),
      cat: e.category,
      amounts: [],
      days: [],
      months: new Set<string>(),
      isEssential: e.is_essential,
    };
    bucket.amounts.push(e.amount_brl);
    const dayNum = Number.parseInt(e.occurred_on.slice(8, 10), 10);
    if (Number.isFinite(dayNum)) bucket.days.push(dayNum);
    bucket.months.add(e.competence_month);
    groups.set(norm, bucket);
  }

  const candidates: RecurringCandidate[] = [];
  for (const g of groups.values()) {
    if (g.months.size < 2) continue;
    const avg = g.amounts.reduce((s, v) => s + v, 0) / g.amounts.length;
    const maxDev = Math.max(...g.amounts.map((v) => Math.abs(v - avg)));
    if (avg > 0 && maxDev / avg > 0.25) continue;

    const avgDay =
      g.days.length > 0
        ? Math.round(g.days.reduce((s, d) => s + d, 0) / g.days.length)
        : 10;

    candidates.push({
      description: g.rawDesc,
      category: g.cat,
      average_amount_brl: round(avg, 2),
      occurrences: g.amounts.length,
      suggested_due_day: Math.max(1, Math.min(28, avgDay)),
      is_essential: g.isEssential,
    });
  }

  return candidates.sort((a, b) => b.average_amount_brl - a.average_amount_brl).slice(0, 8);
}

export function projectSavingsGoal(
  goal: SavingsGoal,
  macro: MacroBenchmarks,
  today: Date = new Date()
): GoalProjection {
  const target = Math.max(0.01, goal.target_amount_brl);
  const current = Math.max(0, goal.current_amount_brl);
  const monthly = Math.max(0, goal.monthly_contribution_brl);
  const remaining = round(Math.max(0, goal.target_amount_brl - current), 2);
  const progressPct = round(clamp((current / target) * 100, 0, 100), 1);

  const cdi = macro.cdi_annual_pct > 0 ? macro.cdi_annual_pct : 11.15;
  const selic = macro.selic_annual_pct > 0 ? macro.selic_annual_pct : 11.25;
  const ipcaPlus =
    (macro.ipca_12m_pct > 0 ? macro.ipca_12m_pct : 4.5) +
    (macro.tesouro_ipca_2035_real_pct > 0 ? macro.tesouro_ipca_2035_real_pct : 6.0);

  let netAnnualPct = 0;
  if (goal.yield_benchmark === "cdi") netAnnualPct = cdi * 0.825;
  else if (goal.yield_benchmark === "selic") netAnnualPct = selic * 0.825;
  else if (goal.yield_benchmark === "ipca_plus") netAnnualPct = ipcaPlus * 0.85;

  const monthlyRate = netAnnualPct > 0 ? (1 + netAnnualPct / 100) ** (1 / 12) - 1 : 0;
  const estMonthlyYield = round(current * monthlyRate, 2);

  let estMonths: number | null = 0;
  if (remaining > 0) {
    if (monthly <= 0 && estMonthlyYield <= 0) {
      estMonths = null;
    } else {
      let bal = current;
      let count = 0;
      while (bal < goal.target_amount_brl && count < 360) {
        bal = bal * (1 + monthlyRate) + monthly;
        count += 1;
      }
      estMonths = count >= 360 ? null : count;
    }
  }

  let completionMonth: string | null = null;
  if (estMonths !== null) {
    const dt = new Date(today.getFullYear(), today.getMonth() + estMonths, 1);
    completionMonth = `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}`;
  }

  let reqMonthly: number | null = null;
  if (goal.target_date && remaining > 0) {
    const [ty, tm] = goal.target_date.split("-").map((s) => Number.parseInt(s, 10));
    if (Number.isFinite(ty) && Number.isFinite(tm)) {
      const monthsDiff = Math.max(
        1,
        (ty - today.getFullYear()) * 12 + (tm - 1 - today.getMonth())
      );
      reqMonthly = round(remaining / monthsDiff, 2);
    }
  }

  return {
    goal,
    progress_pct: progressPct,
    remaining_brl: remaining,
    effective_annual_rate_pct: round(netAnnualPct, 2),
    estimated_monthly_yield_brl: estMonthlyYield,
    estimated_months_to_target: estMonths,
    estimated_completion_month: completionMonth,
    required_monthly_for_target_date_brl: reqMonthly,
  };
}

export function build12MonthPersonalRunway(params: {
  cashflow: CashflowSummary;
  entries: CashflowEntry[];
  bills: RecurringBill[];
}): MonthlyRunwayProjection[] {
  const { cashflow, entries, bills } = params;
  const installmentRegex = /(?:parc(?:ela)?\s*)?\b(\d{1,2})\s*\/\s*(\d{1,2})\b/i;
  const activeInstallments: Array<{ amountBrl: number; remainingMonths: number }> = [];

  for (const e of entries) {
    if (e.entry_type !== "expense") continue;
    if (e.installment_index && e.installment_total && e.installment_total > e.installment_index) {
      activeInstallments.push({
        amountBrl: e.amount_brl,
        remainingMonths: e.installment_total - e.installment_index,
      });
      continue;
    }
    const m = e.description.match(installmentRegex);
    if (m) {
      const k = Number.parseInt(m[1], 10);
      const n = Number.parseInt(m[2], 10);
      if (k >= 1 && k < n && n <= 48) {
        activeInstallments.push({ amountBrl: e.amount_brl, remainingMonths: n - k });
      }
    }
  }

  const burn = computeRecurringBurnSummary(bills);
  const existingInst = cashflow.monthly_existing_installments_brl ?? 0;
  const creditLimit = cashflow.credit_card_limit_brl ?? 0;
  const creditUsed = Math.max(0, cashflow.credit_card_used_brl ?? 0);
  let runningCash = Math.max(0, cashflow.available_checking_cash_brl ?? 0);

  const projections: MonthlyRunwayProjection[] = [];
  for (let offset = 1; offset <= 12; offset += 1) {
    const extraInst = activeInstallments
      .filter((inst) => inst.remainingMonths >= offset)
      .reduce((sum, inst) => sum + inst.amountBrl, 0);
    const committedInst = round(
      Math.max(0, existingInst * Math.max(0, 1 - (offset - 1) * 0.12)) + extraInst,
      2
    );

    // Avoid double-counting recurring bills against ledger expenses by taking the higher of recorded vs recurring burn
    const effectiveEssential = Math.max(
      cashflow.monthly_essential_expenses_brl,
      burn.monthlyExpenseBurnBrl
    );
    const effectiveIncome = Math.max(cashflow.monthly_income_brl, burn.monthlyIncomeBrl);
    const monthlySurplus = round(
      effectiveIncome - effectiveEssential - cashflow.monthly_lifestyle_expenses_brl - committedInst,
      2
    );

    runningCash = round(Math.max(0, runningCash + monthlySurplus), 2);
    const releasedCredit =
      creditUsed > 0 ? Math.min(creditUsed, offset * Math.max(250, creditUsed / 8)) : 0;
    const availableCredit = round(Math.max(0, creditLimit - (creditUsed - releasedCredit)), 2);

    const light: FinanceTrafficLight =
      monthlySurplus > 0 && !cashflow.has_revolving_debt
        ? "GREEN"
        : runningCash > 0
          ? "YELLOW"
          : "RED";

    projections.push({
      month_offset: offset,
      month_label: `M+${offset}`,
      committed_installments_brl: committedInst,
      recurring_bills_brl: burn.monthlyExpenseBurnBrl,
      projected_free_cash_brl: runningCash,
      available_credit_brl: availableCredit,
      traffic_light: light,
    });
  }

  return projections;
}
