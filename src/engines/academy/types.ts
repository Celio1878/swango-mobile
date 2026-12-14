import type { FinanceTrafficLight } from "../types";

export interface BilingualText {
  en: string;
  pt: string;
}

export type AcademyTrackId =
  | "salary_bills"
  | "cashflow_debt"
  | "financial_security"
  | "investing_b3";

export interface AcademyLesson {
  id: string;
  trackId: AcademyTrackId;
  title: BilingualText;
  durationMinutes: number;
  summary: BilingualText;
  keyRules: BilingualText[];
  practicalExample: BilingualText;
}

export interface AcademyQuizQuestion {
  id: string;
  trackId: AcademyTrackId;
  question: BilingualText;
  options: BilingualText[];
  correctIndex: number;
  explanation: BilingualText;
}

export interface AcademyTrack {
  id: AcademyTrackId;
  badge: BilingualText;
  title: BilingualText;
  subtitle: BilingualText;
  lessons: AcademyLesson[];
  quiz: AcademyQuizQuestion[];
}

export interface SecurityChecklistItem {
  id: string;
  category: "digital_protection" | "anti_scam_resilience";
  title: BilingualText;
  detail: BilingualText;
  weight: number;
}

export interface B3AssetClassEducationRow {
  assetClass: string;
  riskLevel: BilingualText;
  liquidity: BilingualText;
  taxRule: BilingualText;
  idealGoal: BilingualText;
}

export type SalaryRulePreset = "50-30-20" | "60-20-20" | "70-15-15";

export interface SalaryAllocationInput {
  netSalaryBrl: number;
  fixedBillsBrl: number;
  variableLifestyleBrl: number;
  rulePreset: SalaryRulePreset;
}

export interface SalaryAllocationResult {
  netSalaryBrl: number;
  rulePreset: SalaryRulePreset;
  targetPct: { essentials: number; lifestyle: number; futureReserve: number };
  targetBrl: { essentials: number; lifestyle: number; futureReserve: number };
  actualBrl: { essentials: number; lifestyle: number; remainingForFuture: number };
  actualPct: { essentials: number; lifestyle: number; remainingForFuture: number };
  dailyDiscretionarySafeBrl: number;
  payYourselfFirstTransferBrl: number;
  status: FinanceTrafficLight;
  headline: BilingualText;
  recommendations: BilingualText[];
}

export interface InstallmentStackInput {
  monthlyNetIncomeBrl: number;
  averageInstallmentBrl: number;
  activeInstallmentPlansCount: number;
  avgDurationMonths: number;
  revolvingDebtBrl: number;
  revolvingMonthlyRatePct: number;
}

export interface InstallmentStackResult {
  monthlyInstallmentTotalBrl: number;
  incomeCommittedPct: number;
  safeInstallmentCeilingBrl: number;
  totalCommittedAcrossMonthsBrl: number;
  freeIncomeAfterInstallmentsBrl: number;
  revolvingDebt12mSnowballBrl: number;
  revolvingInterestCost12mBrl: number;
  status: FinanceTrafficLight;
  explanation: BilingualText;
}

export interface EmergencyReserveInput {
  monthlyEssentialBillsBrl: number;
  currentReserveBrl: number;
  monthlyContributionBrl: number;
  employmentProfile: "clt_stable" | "autonomous_variable" | "entrepreneur";
  cdiAnnualPct: number;
}

export interface EmergencyReserveResult {
  recommendedMonths: number;
  targetReserveBrl: number;
  currentCoverageMonths: number;
  remainingGapBrl: number;
  progressPct: number;
  estimatedMonthsToGoal: number | null;
  monthlyCdiYieldOnCurrentBrl: number;
  status: FinanceTrafficLight;
  guidance: BilingualText;
}

export interface SecurityAuditResult {
  checkedCount: number;
  totalCount: number;
  scorePct: number;
  readinessLevel: "vulnerable" | "developing" | "fortified";
  status: FinanceTrafficLight;
  priorityGaps: SecurityChecklistItem[];
}

export interface CompoundProjectionInput {
  initialAmountBrl: number;
  monthlyContributionBrl: number;
  years: number;
  nominalAnnualReturnPct: number;
  inflationAnnualPct: number;
}

export interface CompoundYearlyMilestone {
  year: number;
  totalContributedBrl: number;
  nominalBalanceBrl: number;
  realBalanceBrl: number;
  interestEarnedBrl: number;
}

export interface CompoundProjectionResult {
  years: number;
  totalContributedBrl: number;
  nominalFinalBalanceBrl: number;
  compoundInterestEarnedBrl: number;
  realFinalBalanceBrl: number;
  realAnnualReturnPct: number;
  estimatedMonthlyPassiveIncomeRealBrl: number;
  milestones: CompoundYearlyMilestone[];
}

export interface DarfLearningScenarioInput {
  assetClass: "STOCK" | "FII" | "ETF" | "BDR";
  tradeMode: "swing" | "day_trade";
  monthlyGrossSalesBrl: number;
  grossProfitBrl: number;
  accumulatedPriorLossBrl: number;
}

export interface DarfLearningScenarioResult {
  isExempt20k: boolean;
  taxRatePct: number;
  lossOffsetAppliedBrl: number;
  netTaxableProfitBrl: number;
  darfTaxDueBrl: number;
  remainingLossCarryforwardBrl: number;
  minimumDarfPaymentRuleNote: boolean;
  ruleSummary: BilingualText;
}

export interface AcademyProgressState {
  completedLessonIds: string[];
  checkedSecurityIds: string[];
  quizAnswers: Record<string, number>;
}
