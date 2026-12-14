import type { FinanceTrafficLight } from "../types";
import { ACADEMY_TRACKS, SECURITY_AUDIT_CHECKLIST } from "./data";
import type {
  AcademyProgressState,
  CompoundProjectionInput,
  CompoundProjectionResult,
  CompoundYearlyMilestone,
  DarfLearningScenarioInput,
  DarfLearningScenarioResult,
  EmergencyReserveInput,
  EmergencyReserveResult,
  InstallmentStackInput,
  InstallmentStackResult,
  SalaryAllocationInput,
  SalaryAllocationResult,
  SalaryRulePreset,
  SecurityAuditResult,
} from "./types";

const RULE_SPLITS: Record<
  SalaryRulePreset,
  { essentials: number; lifestyle: number; futureReserve: number }
> = {
  "50-30-20": { essentials: 50, lifestyle: 30, futureReserve: 20 },
  "60-20-20": { essentials: 60, lifestyle: 20, futureReserve: 20 },
  "70-15-15": { essentials: 70, lifestyle: 15, futureReserve: 15 },
};

function round2(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}

export function computeSalaryAllocationPlan(
  input: SalaryAllocationInput
): SalaryAllocationResult {
  const netSalaryBrl = Math.max(0, round2(input.netSalaryBrl));
  const fixedBillsBrl = Math.max(0, round2(input.fixedBillsBrl));
  const variableLifestyleBrl = Math.max(0, round2(input.variableLifestyleBrl));
  const split = RULE_SPLITS[input.rulePreset] ?? RULE_SPLITS["50-30-20"];

  const targetBrl = {
    essentials: round2((netSalaryBrl * split.essentials) / 100),
    lifestyle: round2((netSalaryBrl * split.lifestyle) / 100),
    futureReserve: round2((netSalaryBrl * split.futureReserve) / 100),
  };

  const remainingForFuture = round2(netSalaryBrl - fixedBillsBrl - variableLifestyleBrl);

  const actualPct =
    netSalaryBrl > 0
      ? {
          essentials: round2((fixedBillsBrl / netSalaryBrl) * 100),
          lifestyle: round2((variableLifestyleBrl / netSalaryBrl) * 100),
          remainingForFuture: round2((remainingForFuture / netSalaryBrl) * 100),
        }
      : { essentials: 0, lifestyle: 0, remainingForFuture: 0 };

  const dailyDiscretionarySafeBrl = round2(Math.max(0, targetBrl.lifestyle / 30));
  const payYourselfFirstTransferBrl = targetBrl.futureReserve;

  let status: FinanceTrafficLight = "GREEN";
  if (netSalaryBrl <= 0 || remainingForFuture <= 0 || actualPct.essentials > 75) {
    status = "RED";
  } else if (
    actualPct.remainingForFuture < split.futureReserve ||
    actualPct.essentials > split.essentials + 10
  ) {
    status = "YELLOW";
  }

  const recommendations: Array<{ en: string; pt: string }> = [];
  if (actualPct.essentials > split.essentials) {
    const excessBrl = round2(fixedBillsBrl - targetBrl.essentials);
    recommendations.push({
      en: `Essential bills exceed the ${split.essentials}% ceiling by R$ ${excessBrl.toFixed(2)}.`,
      pt: `Suas contas essenciais passam o teto de ${split.essentials}% em R$ ${excessBrl.toFixed(2)}.`,
    });
  } else {
    recommendations.push({
      en: `Fixed bills are controlled within ${actualPct.essentials}% of take-home pay.`,
      pt: `Suas contas fixas estão sob controle (${actualPct.essentials}% da renda líquida).`,
    });
  }

  recommendations.push({
    en: `Automate R$ ${payYourselfFirstTransferBrl.toFixed(2)} transfer on payday.`,
    pt: `Programe transferência de R$ ${payYourselfFirstTransferBrl.toFixed(2)} no dia do salário.`,
  });

  const headline =
    status === "GREEN"
      ? {
          en: "Balanced paycheck structure with positive monthly savings.",
          pt: "Divisão salarial equilibrada com geração mensal de reserva.",
        }
      : status === "YELLOW"
        ? {
            en: "Bills covered, but savings margin is below the target rule.",
            pt: "Contas pagas, mas sobra mensal abaixo da meta.",
          }
        : {
            en: "Warning: Expenses consume almost all or more than your salary.",
            pt: "Alerta: Despesas consomem quase todo o salário ou geram déficit.",
          };

  return {
    netSalaryBrl,
    rulePreset: input.rulePreset,
    targetPct: split,
    targetBrl,
    actualBrl: {
      essentials: fixedBillsBrl,
      lifestyle: variableLifestyleBrl,
      remainingForFuture,
    },
    actualPct,
    dailyDiscretionarySafeBrl,
    payYourselfFirstTransferBrl,
    status,
    headline,
    recommendations,
  };
}

export function computeInstallmentStackTrap(
  input: InstallmentStackInput
): InstallmentStackResult {
  const income = Math.max(0, round2(input.monthlyNetIncomeBrl));
  const avgInst = Math.max(0, round2(input.averageInstallmentBrl));
  const count = Math.max(0, Math.round(input.activeInstallmentPlansCount));
  const duration = Math.max(1, Math.min(36, Math.round(input.avgDurationMonths)));
  const revDebt = Math.max(0, round2(input.revolvingDebtBrl));
  const revRate = Math.max(0, Math.min(30, input.revolvingMonthlyRatePct));

  const monthlyInstallmentTotalBrl = round2(avgInst * count);
  const incomeCommittedPct =
    income > 0 ? round2((monthlyInstallmentTotalBrl / income) * 100) : 0;
  const safeInstallmentCeilingBrl = round2(income * 0.15);
  const totalCommittedAcrossMonthsBrl = round2(monthlyInstallmentTotalBrl * duration);
  const freeIncomeAfterInstallmentsBrl = round2(
    Math.max(0, income - monthlyInstallmentTotalBrl)
  );

  const revolvingDebt12mSnowballBrl =
    revDebt > 0 ? round2(revDebt * (1 + revRate / 100) ** 12) : 0;
  const revolvingInterestCost12mBrl = round2(
    Math.max(0, revolvingDebt12mSnowballBrl - revDebt)
  );

  let status: FinanceTrafficLight = "GREEN";
  if (revDebt > 0 || incomeCommittedPct > 25) status = "RED";
  else if (incomeCommittedPct > 15) status = "YELLOW";

  const explanation =
    revDebt > 0
      ? {
          en: `Carrying R$ ${revDebt.toFixed(2)} in revolving debt at ${revRate}%/mo reaches R$ ${revolvingDebt12mSnowballBrl.toFixed(2)} in 12 months.`,
          pt: `Manter R$ ${revDebt.toFixed(2)} no rotativo a ${revRate}%/mês vira R$ ${revolvingDebt12mSnowballBrl.toFixed(2)} em 12 meses.`,
        }
      : {
          en: `${count} plans of R$ ${avgInst.toFixed(2)} lock R$ ${monthlyInstallmentTotalBrl.toFixed(2)}/mo (${incomeCommittedPct}% of income).`,
          pt: `${count} parcelas de R$ ${avgInst.toFixed(2)} travam R$ ${monthlyInstallmentTotalBrl.toFixed(2)}/mês (${incomeCommittedPct}% da renda).`,
        };

  return {
    monthlyInstallmentTotalBrl,
    incomeCommittedPct,
    safeInstallmentCeilingBrl,
    totalCommittedAcrossMonthsBrl,
    freeIncomeAfterInstallmentsBrl,
    revolvingDebt12mSnowballBrl,
    revolvingInterestCost12mBrl,
    status,
    explanation,
  };
}

export function computeEmergencyReservePlan(
  input: EmergencyReserveInput
): EmergencyReserveResult {
  const essential = Math.max(0, round2(input.monthlyEssentialBillsBrl));
  const current = Math.max(0, round2(input.currentReserveBrl));
  const contrib = Math.max(0, round2(input.monthlyContributionBrl));
  const cdiAnnual = Math.max(0, input.cdiAnnualPct);

  const recommendedMonths =
    input.employmentProfile === "clt_stable"
      ? 6
      : input.employmentProfile === "autonomous_variable"
        ? 9
        : 12;

  const targetReserveBrl = round2(essential * recommendedMonths);
  const currentCoverageMonths = essential > 0 ? round2(current / essential) : 0;
  const remainingGapBrl = round2(Math.max(0, targetReserveBrl - current));
  const progressPct =
    targetReserveBrl > 0
      ? Math.min(100, round2((current / targetReserveBrl) * 100))
      : current > 0
        ? 100
        : 0;

  const netAnnualCdi = cdiAnnual * 0.825;
  const monthlyRate = (1 + netAnnualCdi / 100) ** (1 / 12) - 1;
  const monthlyCdiYieldOnCurrentBrl = round2(current * monthlyRate);

  let estimatedMonthsToGoal: number | null = 0;
  if (remainingGapBrl > 0) {
    if (contrib <= 0 && monthlyCdiYieldOnCurrentBrl <= 0) {
      estimatedMonthsToGoal = null;
    } else {
      let balance = current;
      let months = 0;
      while (balance < targetReserveBrl && months < 360) {
        balance = balance * (1 + monthlyRate) + contrib;
        months += 1;
      }
      estimatedMonthsToGoal = months >= 360 ? null : months;
    }
  }

  let status: FinanceTrafficLight = "GREEN";
  if (currentCoverageMonths < 3) status = "RED";
  else if (currentCoverageMonths < recommendedMonths) status = "YELLOW";

  const guidance =
    remainingGapBrl <= 0
      ? {
          en: `Emergency reserve covers ${currentCoverageMonths} months and earns ~R$ ${monthlyCdiYieldOnCurrentBrl.toFixed(2)}/mo.`,
          pt: `Reserva cobre ${currentCoverageMonths} meses e rende ~R$ ${monthlyCdiYieldOnCurrentBrl.toFixed(2)}/mês.`,
        }
      : {
          en: `Need R$ ${remainingGapBrl.toFixed(2)} more to reach ${recommendedMonths} months in daily-liquidity CDI.`,
          pt: `Faltam R$ ${remainingGapBrl.toFixed(2)} para atingir ${recommendedMonths} meses em liquidez diária.`,
        };

  return {
    recommendedMonths,
    targetReserveBrl,
    currentCoverageMonths,
    remainingGapBrl,
    progressPct,
    estimatedMonthsToGoal,
    monthlyCdiYieldOnCurrentBrl,
    status,
    guidance,
  };
}

export function computeSecurityAuditScore(checkedIds: string[]): SecurityAuditResult {
  const checkedSet = new Set(checkedIds);
  const matched = SECURITY_AUDIT_CHECKLIST.filter((item) => checkedSet.has(item.id));
  const priorityGaps = SECURITY_AUDIT_CHECKLIST.filter((item) => !checkedSet.has(item.id));

  const totalCount = SECURITY_AUDIT_CHECKLIST.length;
  const checkedCount = matched.length;
  const scorePct = round2((checkedCount / totalCount) * 100);

  let readinessLevel: SecurityAuditResult["readinessLevel"] = "vulnerable";
  let status: FinanceTrafficLight = "RED";
  if (scorePct >= 80) {
    readinessLevel = "fortified";
    status = "GREEN";
  } else if (scorePct >= 50) {
    readinessLevel = "developing";
    status = "YELLOW";
  }

  return {
    checkedCount,
    totalCount,
    scorePct,
    readinessLevel,
    status,
    priorityGaps,
  };
}

export function computeCompoundInvestmentProjection(
  input: CompoundProjectionInput
): CompoundProjectionResult {
  const initial = Math.max(0, round2(input.initialAmountBrl));
  const monthly = Math.max(0, round2(input.monthlyContributionBrl));
  const years = Math.max(1, Math.min(40, Math.round(input.years)));
  const nomAnnual = Math.max(0, Math.min(40, input.nominalAnnualReturnPct));
  const infAnnual = Math.max(0, Math.min(30, input.inflationAnnualPct));

  const realAnnualFactor = (1 + nomAnnual / 100) / (1 + infAnnual / 100) - 1;
  const realAnnualReturnPct = round2(realAnnualFactor * 100);
  const nomMonthlyRate = (1 + nomAnnual / 100) ** (1 / 12) - 1;
  const realMonthlyRate = (1 + realAnnualFactor) ** (1 / 12) - 1;

  let nomBalance = initial;
  let realBalance = initial;
  let contributed = initial;
  const milestones: CompoundYearlyMilestone[] = [];

  for (let y = 1; y <= years; y += 1) {
    for (let m = 0; m < 12; m += 1) {
      nomBalance = nomBalance * (1 + nomMonthlyRate) + monthly;
      realBalance = realBalance * (1 + realMonthlyRate) + monthly;
      contributed += monthly;
    }
    if (y === 1 || y % 5 === 0 || y === years) {
      milestones.push({
        year: y,
        totalContributedBrl: round2(contributed),
        nominalBalanceBrl: round2(nomBalance),
        realBalanceBrl: round2(realBalance),
        interestEarnedBrl: round2(Math.max(0, nomBalance - contributed)),
      });
    }
  }

  const totalContributedBrl = round2(contributed);
  const nominalFinalBalanceBrl = round2(nomBalance);
  const compoundInterestEarnedBrl = round2(Math.max(0, nominalFinalBalanceBrl - totalContributedBrl));
  const realFinalBalanceBrl = round2(realBalance);
  const estimatedMonthlyPassiveIncomeRealBrl = round2(realFinalBalanceBrl * 0.005);

  return {
    years,
    totalContributedBrl,
    nominalFinalBalanceBrl,
    compoundInterestEarnedBrl,
    realFinalBalanceBrl,
    realAnnualReturnPct,
    estimatedMonthlyPassiveIncomeRealBrl,
    milestones,
  };
}

export function evaluateDarfLearningScenario(
  input: DarfLearningScenarioInput
): DarfLearningScenarioResult {
  const grossSales = Math.max(0, round2(input.monthlyGrossSalesBrl));
  const grossProfit = round2(input.grossProfitBrl);
  const priorLoss = Math.max(0, round2(input.accumulatedPriorLossBrl));

  const isExempt20k =
    input.assetClass === "STOCK" &&
    input.tradeMode === "swing" &&
    grossSales <= 20000 &&
    grossProfit > 0;

  let taxRatePct = 15;
  if (input.assetClass === "FII" || input.tradeMode === "day_trade") {
    taxRatePct = 20;
  }

  if (grossProfit <= 0) {
    const newLossCarry = round2(priorLoss + Math.abs(grossProfit));
    return {
      isExempt20k: false,
      taxRatePct: 0,
      lossOffsetAppliedBrl: 0,
      netTaxableProfitBrl: 0,
      darfTaxDueBrl: 0,
      remainingLossCarryforwardBrl: newLossCarry,
      minimumDarfPaymentRuleNote: false,
      ruleSummary: {
        en: `No tax due on loss. Carry forward R$ ${newLossCarry.toFixed(2)}.`,
        pt: `Sem imposto no prejuízo. Acumule R$ ${newLossCarry.toFixed(2)} para compensar.`,
      },
    };
  }

  if (isExempt20k) {
    return {
      isExempt20k: true,
      taxRatePct: 0,
      lossOffsetAppliedBrl: 0,
      netTaxableProfitBrl: 0,
      darfTaxDueBrl: 0,
      remainingLossCarryforwardBrl: priorLoss,
      minimumDarfPaymentRuleNote: false,
      ruleSummary: {
        en: `Exempt! Stock swing sales (R$ ${grossSales.toFixed(2)}) <= R$ 20,000.00.`,
        pt: `Isento! Vendas swing de ações (R$ ${grossSales.toFixed(2)}) <= R$ 20.000,00.`,
      },
    };
  }

  const lossOffsetAppliedBrl = round2(Math.min(grossProfit, priorLoss));
  const netTaxableProfitBrl = round2(Math.max(0, grossProfit - lossOffsetAppliedBrl));
  const remainingLossCarryforwardBrl = round2(Math.max(0, priorLoss - lossOffsetAppliedBrl));
  const darfTaxDueBrl = round2((netTaxableProfitBrl * taxRatePct) / 100);
  const minimumDarfPaymentRuleNote = darfTaxDueBrl > 0 && darfTaxDueBrl < 10;

  return {
    isExempt20k: false,
    taxRatePct,
    lossOffsetAppliedBrl,
    netTaxableProfitBrl,
    darfTaxDueBrl,
    remainingLossCarryforwardBrl,
    minimumDarfPaymentRuleNote,
    ruleSummary: {
      en: `${taxRatePct}% DARF 6015 on R$ ${netTaxableProfitBrl.toFixed(2)} net profit.`,
      pt: `DARF 6015 (${taxRatePct}%) sobre lucro líquido de R$ ${netTaxableProfitBrl.toFixed(2)}.`,
    },
  };
}

export function buildDefaultAcademyProgress(): AcademyProgressState {
  return {
    completedLessonIds: [],
    checkedSecurityIds: [],
    quizAnswers: {},
  };
}

export function computeOverallAcademyProgress(state: AcademyProgressState): {
  totalLessons: number;
  completedLessons: number;
  totalQuestions: number;
  correctQuestions: number;
  securityAuditScorePct: number;
  overallMasteryPct: number;
} {
  const allLessons = ACADEMY_TRACKS.flatMap((t) => t.lessons);
  const allQuestions = ACADEMY_TRACKS.flatMap((t) => t.quiz);
  const completedSet = new Set(state.completedLessonIds);
  const completedLessons = allLessons.filter((l) => completedSet.has(l.id)).length;

  let correctQuestions = 0;
  for (const q of allQuestions) {
    if (state.quizAnswers[q.id] === q.correctIndex) correctQuestions += 1;
  }
  const securityAudit = computeSecurityAuditScore(state.checkedSecurityIds);

  const lessonRatio = allLessons.length > 0 ? completedLessons / allLessons.length : 0;
  const quizRatio = allQuestions.length > 0 ? correctQuestions / allQuestions.length : 0;
  const securityRatio = securityAudit.scorePct / 100;
  const overallMasteryPct = round2(
    (lessonRatio * 0.4 + quizRatio * 0.3 + securityRatio * 0.3) * 100
  );

  return {
    totalLessons: allLessons.length,
    completedLessons,
    totalQuestions: allQuestions.length,
    correctQuestions,
    securityAuditScorePct: securityAudit.scorePct,
    overallMasteryPct,
  };
}
