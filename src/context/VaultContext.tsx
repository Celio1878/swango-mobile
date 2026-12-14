import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "../auth/AuthProvider";
import { learnFromUserFeedback, predictCategory } from "../engines/autoCategorizer";
import {
  buildAssetSnapshotFromHolding,
  EMPTY_MACRO_BENCHMARKS,
} from "../engines/catalog";
import { computeChainedVoteHash, sha256Hex } from "../engines/crypto";
import { calculateMonthlyDarf } from "../engines/darf";
import {
  buildCashflowSankey,
  buildSpendingHeatmap,
  computeFinancialHealthAndNetWorth,
  computeVarianceWaterfallAndAnomalies,
  detectMoneyLeaksAndPlaybook,
  type CashflowSankeyData,
  type FiveFactorHealthScore,
  type MoneyLeaksAndPlaybookData,
  type SpendingHeatmapData,
  type VarianceAndAnomaliesData,
} from "../engines/dataScience";
import { deriveHoldingsFromTrades, summarizeCashflow } from "../engines/marketCashflow";
import {
  build12MonthPersonalRunway,
  computeCreditCardCycle,
  computeRecurringBurnSummary,
  computeUpcomingBills,
  detectRecurringCandidates,
  evaluateBudgetEnvelopes,
  projectSavingsGoal,
  rollUpAccounts,
} from "../engines/personalFinance";
import {
  evaluateAnalyticalDecision,
  isAlignedWithReview,
  runDataEngineeringPipeline,
} from "../engines/pipelineReports";
import { applyPrivacyMask, exportSwanGoPackage, verifySwanGoPackage } from "../engines/privacyPackages";
import type {
  AnalyticalVerdict,
  AssetClass,
  B3AssetSnapshot,
  BudgetEnvelope,
  CashflowEntry,
  CashflowSummary,
  CloudWorkspaceMeta,
  CreditCardCycleSummary,
  DataEngineeringPipelineReport,
  DataPipelineHealth,
  DecisionEntry,
  EnvelopeEvaluation,
  FinancialAccount,
  GoalProjection,
  MerchantCategoryPrior,
  MonthlyRunwayProjection,
  PersonalDecisionOutcome,
  PortfolioHolding,
  PrivacyMode,
  RecurringBill,
  RecurringCandidate,
  ReviewerVerdict,
  SavingsGoal,
  SharedSnapshot,
  SwanGoPackageV1,
  TradeProposal,
  TradeRecord,
  UpcomingBillItem,
  WorkspaceMember,
  WorkspaceRole,
} from "../engines/types";
import { getSwanGoTierLimits } from "../engines/freemium";
import { encodeStatelessShareFragment } from "../engines/statelessShare";
import { formatBrl } from "../lib/formatters";
import { rescheduleFinanceReminders } from "../services/notifications";
import {
  fetchMarketQuotesAndMacro,
  type MobileMarketReloadOptions,
  type MobileMarketReloadReport,
  reloadMarketsDetailed as runDetailedMarketReload,
} from "../services/publicMarketFeed";
import { syncTelemetryToHomeWidget } from "../services/widgetBridge";
import { createExpoSqliteDriver } from "../storage/expoSqliteDriver";
import {
  buildEmptyWorkspaceMeta,
  currentMonthKey,
  LocalSwanGoVault,
  type VaultStateSnapshot,
} from "../storage/localVault";

interface VaultContextValue extends VaultStateSnapshot {
  hydrated: boolean;
  hasUserData: boolean;
  cashflowSummary: CashflowSummary;
  pipelineReport: DataEngineeringPipelineReport;
  runway12m: MonthlyRunwayProjection[];
  cardCycles: CreditCardCycleSummary[];
  envelopeEvals: EnvelopeEvaluation[];
  upcomingBills: UpcomingBillItem[];
  recurringBurn: ReturnType<typeof computeRecurringBurnSummary>;
  recurringCandidates: RecurringCandidate[];
  goalProjections: GoalProjection[];
  marketCatalog: B3AssetSnapshot[];
  pipelineHealth: DataPipelineHealth;
  cloudWorkspaces: CloudWorkspaceMeta[];
  cloudSyncStatus: "local" | "syncing" | "synced" | "error";
  canEditFinancials: boolean;
  reportsRemainingRuns: number;
  // Data Science & ML telemetry
  merchantPriors: MerchantCategoryPrior[];
  sankeyData: CashflowSankeyData;
  heatmapData: SpendingHeatmapData;
  varianceData: VarianceAndAnomaliesData;
  healthAndNetWorth: FiveFactorHealthScore;
  moneyLeaks: MoneyLeaksAndPlaybookData;
  learnCategoryFeedback: (description: string, chosenCategory: string, isEssential: boolean) => void;
  getVaultInstance: () => LocalSwanGoVault | null;
  // Account & Card actions
  upsertAccount: (account: Omit<FinancialAccount, "updated_at">) => void;
  deleteAccount: (id: string) => void;
  // Envelope actions
  upsertEnvelope: (env: BudgetEnvelope) => void;
  deleteEnvelope: (id: string) => void;
  // Recurring Bills actions
  upsertBill: (bill: Omit<RecurringBill, "updated_at">) => void;
  deleteBill: (id: string) => void;
  markBillPaid: (billId: string) => void;
  // Savings Goals actions
  upsertGoal: (goal: Omit<SavingsGoal, "updated_at">) => void;
  deleteGoal: (id: string) => void;
  // Cashflow, Holdings & Trades
  addCashflowEntry: (entry: Omit<CashflowEntry, "id">) => void;
  addInstallmentCashflowEntries: (params: {
    account_id?: string | null;
    category: string;
    description: string;
    totalAmountBrl: number;
    installmentsCount: number;
    is_essential: boolean;
    startDateIso: string;
    receipt_thumbnail_uri?: string | null;
  }) => void;
  importCashflowEntries: (entries: CashflowEntry[]) => number;
  removeCashflowEntry: (id: string) => void;
  addOrUpdateHolding: (holding: PortfolioHolding) => void;
  removeHolding: (ticker: string) => void;
  importHoldings: (holdings: PortfolioHolding[]) => number;
  importTrades: (trades: TradeRecord[]) => number;
  setCompareTickers: (tickers: string[]) => void;
  updateWorkspaceSettings: (patch: Partial<VaultStateSnapshot["meta"]>) => void;
  // Market & Cloud
  refreshMarketQuotes: (tickers: string[]) => Promise<{ fetched: number; error?: string }>;
  reloadMarketsDetailed: (options: MobileMarketReloadOptions) => Promise<MobileMarketReloadReport>;
  lastMarketReloadAt: string | null;
  syncNow: () => Promise<boolean>;
  switchCloudWorkspace: (workspaceId: string) => Promise<void>;
  createCloudWorkspace: (name: string) => Promise<{ ok: boolean; error?: string }>;
  inviteCloudMember: (email: string, role: WorkspaceRole) => Promise<{ ok: boolean; error?: string }>;
  // Decisions, Proposals & Snapshots
  recordDecision: (params: {
    title: string;
    category: DecisionEntry["category"];
    ticker?: string;
    amount_brl: number;
    reference_price_brl?: number;
    finance_traffic_light: CashflowSummary["finance_health_status"];
    review_verdict: AnalyticalVerdict;
    review_score: number;
    review_rationale: string;
    personal_decision: PersonalDecisionOutcome;
    personal_notes: string;
  }) => DecisionEntry;
  removeDecision: (id: string) => void;
  createTradeProposal: (params: {
    title: string;
    proposal_type: TradeProposal["proposal_type"];
    ticker?: string;
    side: TradeProposal["side"];
    proposed_amount_brl: number;
    entry_price_brl?: number;
    target_price_brl?: number;
    stop_loss_brl?: number;
    thesis_notes: string;
  }) => Promise<{ ok: boolean; proposal?: TradeProposal; error?: string }>;
  voteOnProposal: (params: {
    proposalId: string;
    verdict: ReviewerVerdict;
    rationale: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  createSharedSnapshot: (params: {
    structureType: SharedSnapshot["structure_type"];
    privacyMode: PrivacyMode;
    ttlHours: number;
    linkedProposalId?: string | null;
  }) => Promise<{ snapshot: SharedSnapshot; url: string }>;
  buildSwanGoExport: (privacyMode: PrivacyMode) => SwanGoPackageV1;
  importSwanGoPackage: (pkg: SwanGoPackageV1) => { ok: boolean; message: string };
  // Academy & Report credits
  toggleAcademyLesson: (lessonId: string) => void;
  toggleSecurityChecklistItem: (itemId: string) => void;
  answerAcademyQuiz: (questionId: string, optionIndex: number) => void;
  consumeReportCredit: () => boolean;
  clearWorkspaceData: () => void;
}

const VaultContext = createContext<VaultContextValue | null>(null);

export function VaultProvider({
  children,
  lang = "pt",
}: {
  children: React.ReactNode;
  lang?: "en" | "pt";
}) {
  const { user, isPrivacyVeiled, notificationsEnabled } = useAuth();
  const tierLimits = useMemo(() => getSwanGoTierLimits("pro", false), []);

  const vaultRef = useRef<LocalSwanGoVault | null>(null);
  if (!vaultRef.current) {
    vaultRef.current = new LocalSwanGoVault(createExpoSqliteDriver());
  }

  const [state, setState] = useState<VaultStateSnapshot>(() => vaultRef.current!.loadAll());
  const [merchantPriors, setMerchantPriors] = useState<MerchantCategoryPrior[]>(() =>
    vaultRef.current!.listMerchantPriors()
  );
  const [hydrated, setHydrated] = useState(false);
  const [cloudWorkspaces] = useState<CloudWorkspaceMeta[]>([]);
  const [cloudSyncStatus] = useState<"local" | "syncing" | "synced" | "error">("local");
  const [lastMarketReloadAt, setLastMarketReloadAt] = useState<string | null>(null);
  const [pipelineHealth, setPipelineHealth] = useState<DataPipelineHealth>({
    pipeline_id: "swango_mobile_direct_https",
    status: "uninitialized",
    tests_passed: 0,
    tests_failed: 0,
    freshness: {},
    updated_at: "",
  });

  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => {
    setHydrated(true);
    void fetchMarketQuotesAndMacro([]).then((res) => {
      if (res.pipeline_health) setPipelineHealth(res.pipeline_health);
      if (res.macro && res.macro.source !== "unavailable") {
        vaultRef.current?.saveMacroBenchmarks(res.macro);
        setState((prev) => ({ ...prev, macroBenchmarks: res.macro! }));
      }
    });
  }, []);

  const refreshMarketQuotes = useCallback(async (tickers: string[]) => {
    try {
      const res = await fetchMarketQuotesAndMacro(tickers);
      if (res.pipeline_health) setPipelineHealth(res.pipeline_health);
      if (res.assets.length > 0) {
        vaultRef.current?.upsertMarketSnapshots(res.assets);
      }
      if (res.macro && res.macro.source !== "unavailable") {
        vaultRef.current?.saveMacroBenchmarks(res.macro);
      }
      setState((prev) => {
        const byTicker = new Map(prev.marketSnapshots.map((s) => [s.ticker, s]));
        for (const a of res.assets) byTicker.set(a.ticker, a);
        const holdings = prev.holdings.map((h) => {
          const fresh = byTicker.get(h.ticker);
          return fresh && fresh.close_price_brl > 0
            ? { ...h, current_price_brl: fresh.close_price_brl }
            : h;
        });
        vaultRef.current?.replaceHoldings(holdings);
        const compareTickers = Array.from(
          new Set([...prev.compareTickers, ...res.assets.map((a) => a.ticker)])
        ).slice(0, 6);
        vaultRef.current?.saveCompareTickers(compareTickers);
        return {
          ...prev,
          marketSnapshots: Array.from(byTicker.values()),
          macroBenchmarks:
            res.macro && res.macro.source !== "unavailable" ? res.macro : prev.macroBenchmarks,
          holdings,
          compareTickers,
        };
      });
      return { fetched: res.assets.length };
    } catch (err) {
      return { fetched: 0, error: err instanceof Error ? err.message : "Network error" };
    }
  }, []);

  const reloadMarketsDetailed = useCallback(async (options: MobileMarketReloadOptions) => {
    const mergedTickers = Array.from(
      new Set([
        ...(options.tickers ?? []),
        ...stateRef.current.compareTickers,
        ...stateRef.current.holdings.map((h) => h.ticker),
      ])
    );
    const report = await runDetailedMarketReload({ ...options, tickers: mergedTickers });
    setPipelineHealth(report.pipeline_health);
    setLastMarketReloadAt(report.updatedAt);
    if (report.assets.length > 0) {
      vaultRef.current?.upsertMarketSnapshots(report.assets);
    }
    if (report.macro && report.macro.source !== "unavailable") {
      vaultRef.current?.saveMacroBenchmarks(report.macro);
    }
    setState((prev) => {
      const byTicker = new Map(prev.marketSnapshots.map((s) => [s.ticker, s]));
      for (const a of report.assets) byTicker.set(a.ticker, a);
      const holdings = prev.holdings.map((h) => {
        const fresh = byTicker.get(h.ticker);
        return fresh && fresh.close_price_brl > 0
          ? { ...h, current_price_brl: fresh.close_price_brl }
          : h;
      });
      vaultRef.current?.replaceHoldings(holdings);
      return {
        ...prev,
        marketSnapshots: Array.from(byTicker.values()),
        macroBenchmarks:
          report.macro && report.macro.source !== "unavailable" ? report.macro : prev.macroBenchmarks,
        holdings,
      };
    });
    return report;
  }, []);

  // Derived personal finance rollups (combine structured accounts + manual fallbacks cleanly)
  const accountRollup = useMemo(() => rollUpAccounts(state.accounts), [state.accounts]);
  const hasAccounts = state.accounts.length > 0;

  const effectiveCheckingCash = hasAccounts
    ? accountRollup.availableCheckingCashBrl
    : state.meta.availableCheckingManualBrl;
  const effectiveReserve = hasAccounts
    ? accountRollup.liquidReserveBrl
    : state.meta.liquidReserveManualBrl;
  const effectiveCardLimit = hasAccounts
    ? accountRollup.creditCardLimitBrl
    : state.meta.creditCardLimitManualBrl;
  const effectiveCardUsed = hasAccounts
    ? accountRollup.creditCardUsedBrl
    : state.meta.creditCardUsedManualBrl;
  const effectiveRevolvingDebt = hasAccounts
    ? accountRollup.hasRevolvingDebt
    : state.meta.hasRevolvingDebtManual;

  const currentMonth = currentMonthKey();

  const cashflowSummary = useMemo(
    () =>
      summarizeCashflow(
        state.entries,
        effectiveReserve,
        state.meta.emergencyTargetMonths,
        effectiveRevolvingDebt,
        currentMonth,
        {
          availableCheckingCashBrl: effectiveCheckingCash,
          creditCardLimitBrl: effectiveCardLimit,
          creditCardUsedBrl: effectiveCardUsed,
          monthlyExistingInstallmentsBrl: state.meta.monthlyExistingInstallmentsBrl,
        }
      ),
    [
      state.entries,
      effectiveReserve,
      state.meta.emergencyTargetMonths,
      effectiveRevolvingDebt,
      currentMonth,
      effectiveCheckingCash,
      effectiveCardLimit,
      effectiveCardUsed,
      state.meta.monthlyExistingInstallmentsBrl,
    ]
  );

  const pipelineReport = useMemo(
    () => runDataEngineeringPipeline(state.entries, cashflowSummary, lang),
    [state.entries, cashflowSummary, lang]
  );

  const runway12m = useMemo(
    () =>
      build12MonthPersonalRunway({
        cashflow: cashflowSummary,
        entries: state.entries,
        bills: state.bills,
      }),
    [cashflowSummary, state.entries, state.bills]
  );

  const cardCycles = useMemo(
    () =>
      state.accounts
        .filter((a) => a.account_type === "credit_card" && !a.archived_at)
        .map((card) => computeCreditCardCycle(card, state.entries)),
    [state.accounts, state.entries]
  );

  const envelopeEvals = useMemo(
    () => evaluateBudgetEnvelopes(state.envelopes, state.entries, currentMonth),
    [state.envelopes, state.entries, currentMonth]
  );

  const upcomingBills = useMemo(() => computeUpcomingBills(state.bills, new Date(), 30), [state.bills]);
  const recurringBurn = useMemo(() => computeRecurringBurnSummary(state.bills), [state.bills]);
  const recurringCandidates = useMemo(
    () => detectRecurringCandidates(state.entries, state.bills),
    [state.entries, state.bills]
  );
  const goalProjections = useMemo(
    () => state.goals.map((g) => projectSavingsGoal(g, state.macroBenchmarks)),
    [state.goals, state.macroBenchmarks]
  );

  const sankeyData = useMemo(
    () => buildCashflowSankey(state.entries, cashflowSummary, state.bills),
    [state.entries, cashflowSummary, state.bills]
  );

  const heatmapData = useMemo(
    () => buildSpendingHeatmap(state.entries),
    [state.entries]
  );

  const varianceData = useMemo(
    () => computeVarianceWaterfallAndAnomalies(state.entries, currentMonth),
    [state.entries, currentMonth]
  );

  const healthAndNetWorth = useMemo(
    () =>
      computeFinancialHealthAndNetWorth({
        cashflow: cashflowSummary,
        accounts: state.accounts,
        entries: state.entries,
        holdings: state.holdings,
        budgetEnvelopes: state.envelopes,
      }),
    [cashflowSummary, state.accounts, state.entries, state.holdings, state.envelopes]
  );

  const moneyLeaks = useMemo(
    () =>
      detectMoneyLeaksAndPlaybook({
        entries: state.entries,
        bills: state.bills,
        cashflow: cashflowSummary,
        envelopes: state.envelopes,
      }),
    [state.entries, state.bills, cashflowSummary, state.envelopes]
  );

  const marketCatalog = useMemo(() => {
    const byTicker = new Map<string, B3AssetSnapshot>();
    for (const snap of state.marketSnapshots) byTicker.set(snap.ticker, snap);
    for (const h of state.holdings) {
      const existing = byTicker.get(h.ticker);
      if (!existing) {
        byTicker.set(h.ticker, buildAssetSnapshotFromHolding(h));
      } else if (existing.close_price_brl <= 0 && h.current_price_brl > 0) {
        byTicker.set(h.ticker, { ...existing, close_price_brl: h.current_price_brl });
      }
    }
    return Array.from(byTicker.values());
  }, [state.marketSnapshots, state.holdings]);

  const hasUserData =
    state.accounts.length > 0 ||
    state.entries.length > 0 ||
    state.holdings.length > 0 ||
    state.trades.length > 0 ||
    state.bills.length > 0 ||
    state.goals.length > 0 ||
    state.decisions.length > 0 ||
    effectiveReserve > 0 ||
    effectiveCheckingCash > 0 ||
    effectiveCardLimit > 0;

  // Keep native Home Screen Widgets & Local Notifications synchronized
  useEffect(() => {
    if (!hydrated) return;
    const nextUnpaid = upcomingBills.find((u) => !u.is_paid_this_month);
    const nextBillSummary = nextUnpaid
      ? `${nextUnpaid.bill.title} (${nextUnpaid.due_date_iso.slice(5)})`
      : lang === "pt"
        ? "Sem contas pendentes"
        : "No bills due";

    syncTelemetryToHomeWidget({
      freeCashFormatted: formatBrl(effectiveCheckingCash, isPrivacyVeiled),
      surplusFormatted: `${lang === "pt" ? "Sobra" : "Surplus"}: ${formatBrl(
        cashflowSummary.monthly_investable_surplus_brl,
        isPrivacyVeiled
      )}`,
      trafficLight: pipelineReport.gold.finance_traffic_light,
      nextBillSummary,
      privacyVeiled: isPrivacyVeiled,
      updatedAt: new Date().toISOString(),
    });
  }, [
    hydrated,
    effectiveCheckingCash,
    cashflowSummary.monthly_investable_surplus_brl,
    pipelineReport.gold.finance_traffic_light,
    upcomingBills,
    isPrivacyVeiled,
    lang,
  ]);

  useEffect(() => {
    if (!hydrated) return;
    const darf = calculateMonthlyDarf({ competenceMonth: currentMonth, trades: state.trades });
    void rescheduleFinanceReminders({
      enabled: notificationsEnabled,
      bills: state.bills,
      accounts: state.accounts,
      lang,
      hasPendingDarf: darf.total_darf_due_brl >= 10,
    }).catch(() => undefined);
  }, [hydrated, notificationsEnabled, state.bills, state.accounts, state.trades, currentMonth, lang]);

  // Local-first vault: zero cloud sync needed
  const syncNow = useCallback(async (): Promise<boolean> => true, []);

  const canEditFinancials =
    state.meta.activeRole === "owner" || state.meta.activeRole === "editor";

  const upsertAccount = useCallback(
    (account: Omit<FinancialAccount, "updated_at">) => {
      if (!canEditFinancials) return;
      const full: FinancialAccount = { ...account, updated_at: new Date().toISOString() };
      vaultRef.current?.upsertAccount(full);
      setState((prev) => ({
        ...prev,
        accounts: [full, ...prev.accounts.filter((a) => a.id !== full.id)],
      }));
    },
    [canEditFinancials]
  );

  const deleteAccount = useCallback(
    (id: string) => {
      if (!canEditFinancials) return;
      vaultRef.current?.deleteAccount(id);
      setState((prev) => ({ ...prev, accounts: prev.accounts.filter((a) => a.id !== id) }));
    },
    [canEditFinancials]
  );

  const upsertEnvelope = useCallback(
    (env: BudgetEnvelope) => {
      if (!canEditFinancials) return;
      vaultRef.current?.upsertEnvelope(env);
      setState((prev) => ({
        ...prev,
        envelopes: [env, ...prev.envelopes.filter((e) => e.id !== env.id)],
      }));
    },
    [canEditFinancials]
  );

  const deleteEnvelope = useCallback(
    (id: string) => {
      if (!canEditFinancials) return;
      vaultRef.current?.deleteEnvelope(id);
      setState((prev) => ({ ...prev, envelopes: prev.envelopes.filter((e) => e.id !== id) }));
    },
    [canEditFinancials]
  );

  const upsertBill = useCallback(
    (bill: Omit<RecurringBill, "updated_at">) => {
      if (!canEditFinancials) return;
      const full: RecurringBill = { ...bill, updated_at: new Date().toISOString() };
      vaultRef.current?.upsertBill(full);
      setState((prev) => ({
        ...prev,
        bills: [full, ...prev.bills.filter((b) => b.id !== full.id)],
      }));
    },
    [canEditFinancials]
  );

  const deleteBill = useCallback(
    (id: string) => {
      if (!canEditFinancials) return;
      vaultRef.current?.deleteBill(id);
      setState((prev) => ({ ...prev, bills: prev.bills.filter((b) => b.id !== id) }));
    },
    [canEditFinancials]
  );

  const markBillPaid = useCallback(
    (billId: string) => {
      if (!canEditFinancials) return;
      const month = currentMonthKey();
      const todayIso = new Date().toISOString().slice(0, 10);
      const entry = vaultRef.current?.markBillPaidAndLog(billId, month, todayIso);
      if (!entry) return;
      setState(vaultRef.current!.loadAll());
    },
    [canEditFinancials]
  );

  const upsertGoal = useCallback(
    (goal: Omit<SavingsGoal, "updated_at">) => {
      if (!canEditFinancials) return;
      const full: SavingsGoal = { ...goal, updated_at: new Date().toISOString() };
      vaultRef.current?.upsertGoal(full);
      setState((prev) => ({
        ...prev,
        goals: [full, ...prev.goals.filter((g) => g.id !== full.id)],
      }));
    },
    [canEditFinancials]
  );

  const deleteGoal = useCallback(
    (id: string) => {
      if (!canEditFinancials) return;
      vaultRef.current?.deleteGoal(id);
      setState((prev) => ({ ...prev, goals: prev.goals.filter((g) => g.id !== id) }));
    },
    [canEditFinancials]
  );

  const addCashflowEntry = useCallback(
    (entry: Omit<CashflowEntry, "id">) => {
      if (!canEditFinancials) return;
      const full: CashflowEntry = {
        ...entry,
        id: `cf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      };
      vaultRef.current?.insertCashflowEntry(full);
      setState((prev) => ({ ...prev, entries: [full, ...prev.entries] }));
    },
    [canEditFinancials]
  );

  const addInstallmentCashflowEntries = useCallback(
    (params: {
      account_id?: string | null;
      category: string;
      description: string;
      totalAmountBrl: number;
      installmentsCount: number;
      is_essential: boolean;
      startDateIso: string;
      receipt_thumbnail_uri?: string | null;
    }) => {
      if (!canEditFinancials) return;
      const n = Math.max(1, Math.min(24, Math.round(params.installmentsCount)));
      const perInstallment = Math.round((params.totalAmountBrl / n) * 100) / 100;
      const groupId = `inst-${Date.now()}`;
      const [sy, sm, sd] = params.startDateIso.split("-").map((s) => Number.parseInt(s, 10));
      const baseDate = new Date(sy || 2026, (sm || 1) - 1, sd || 1);

      const created: CashflowEntry[] = [];
      for (let i = 1; i <= n; i += 1) {
        const dt = new Date(baseDate.getFullYear(), baseDate.getMonth() + (i - 1), baseDate.getDate());
        const iso = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
        const entry: CashflowEntry = {
          id: `cf-${groupId}-${i}`,
          account_id: params.account_id ?? null,
          entry_type: "expense",
          category: params.category,
          description: n > 1 ? `${params.description} (${i}/${n})` : params.description,
          amount_brl: perInstallment,
          is_essential: params.is_essential,
          competence_month: iso.slice(0, 7),
          occurred_on: iso,
          source_type: "manual",
          verification_status: "unverified",
          installment_group_id: n > 1 ? groupId : null,
          installment_index: n > 1 ? i : null,
          installment_total: n > 1 ? n : null,
          receipt_thumbnail_uri: i === 1 ? (params.receipt_thumbnail_uri ?? null) : null,
        };
        vaultRef.current?.insertCashflowEntry(entry);
        created.push(entry);
      }

      setState((prev) => ({ ...prev, entries: [...created.reverse(), ...prev.entries] }));
    },
    [canEditFinancials]
  );

  const learnCategoryFeedback = useCallback(
    (description: string, chosenCategory: string, isEssential: boolean) => {
      setMerchantPriors((prev) => {
        const updates = learnFromUserFeedback({
          description,
          chosenCategory,
          isEssential,
          existingPriors: prev,
        });
        if (updates.length === 0) return prev;
        vaultRef.current?.upsertMerchantPriors(updates);
        const merged = new Map<string, MerchantCategoryPrior>();
        for (const p of prev) merged.set(`${p.token}::${p.category}`, p);
        for (const u of updates) merged.set(`${u.token}::${u.category}`, u);
        return Array.from(merged.values());
      });
    },
    []
  );

  const importCashflowEntries = useCallback(
    (incoming: CashflowEntry[]): number => {
      if (!canEditFinancials || incoming.length === 0) return 0;
      let added = 0;
      setState((prev) => {
        const seen = new Set(
          prev.entries.map(
            (e) =>
              `${e.occurred_on}|${e.entry_type}|${e.amount_brl.toFixed(2)}|${e.description.trim().toLowerCase()}`
          )
        );
        const fresh: CashflowEntry[] = [];
        for (const item of incoming) {
          const fp = `${item.occurred_on}|${item.entry_type}|${item.amount_brl.toFixed(2)}|${item.description.trim().toLowerCase()}`;
          if (seen.has(fp)) continue;
          seen.add(fp);
          const needsAutoCat =
            !item.category ||
            item.category === "Essenciais" ||
            item.category === "Estilo de Vida" ||
            item.category === "Outros";
          let enriched = item;
          if (needsAutoCat) {
            const pred = predictCategory(
              item.description,
              item.amount_brl,
              merchantPriors,
              item.entry_type
            );
            if (pred.confidence >= 0.52) {
              enriched = {
                ...item,
                category: pred.category,
                is_essential: pred.isEssential,
              };
            }
          }
          fresh.push(enriched);
          vaultRef.current?.insertCashflowEntry(enriched);
        }
        added = fresh.length;
        return fresh.length > 0 ? { ...prev, entries: [...fresh, ...prev.entries] } : prev;
      });
      return added;
    },
    [canEditFinancials, merchantPriors]
  );

  const removeCashflowEntry = useCallback(
    (id: string) => {
      if (!canEditFinancials) return;
      vaultRef.current?.deleteCashflowEntry(id);
      setState((prev) => ({ ...prev, entries: prev.entries.filter((e) => e.id !== id) }));
    },
    [canEditFinancials]
  );

  const addOrUpdateHolding = useCallback(
    (holding: PortfolioHolding) => {
      if (!canEditFinancials) return;
      const cleanTicker = holding.ticker.trim().toUpperCase();
      if (!cleanTicker) return;
      const clean: PortfolioHolding = { ...holding, ticker: cleanTicker };
      setState((prev) => {
        const exists = prev.holdings.some((h) => h.ticker === cleanTicker);
        const holdings = exists
          ? prev.holdings.map((h) => (h.ticker === cleanTicker ? clean : h))
          : [...prev.holdings, clean];
        const compareTickers = prev.compareTickers.includes(cleanTicker)
          ? prev.compareTickers
          : [...prev.compareTickers, cleanTicker].slice(0, 6);
        vaultRef.current?.replaceHoldings(holdings);
        vaultRef.current?.saveCompareTickers(compareTickers);
        return { ...prev, holdings, compareTickers };
      });
    },
    [canEditFinancials]
  );

  const removeHolding = useCallback(
    (ticker: string) => {
      if (!canEditFinancials) return;
      const clean = ticker.trim().toUpperCase();
      setState((prev) => {
        const holdings = prev.holdings.filter((h) => h.ticker !== clean);
        vaultRef.current?.replaceHoldings(holdings);
        return { ...prev, holdings };
      });
    },
    [canEditFinancials]
  );

  const importHoldings = useCallback(
    (incoming: PortfolioHolding[]): number => {
      if (!canEditFinancials || incoming.length === 0) return 0;
      const tickers: string[] = [];
      setState((prev) => {
        const byTicker = new Map(prev.holdings.map((h) => [h.ticker, h]));
        for (const h of incoming) {
          const clean = h.ticker.trim().toUpperCase();
          if (!clean) continue;
          byTicker.set(clean, { ...h, ticker: clean });
          tickers.push(clean);
        }
        const holdings = Array.from(byTicker.values());
        const compareTickers = Array.from(new Set([...prev.compareTickers, ...tickers])).slice(0, 6);
        vaultRef.current?.replaceHoldings(holdings);
        vaultRef.current?.saveCompareTickers(compareTickers);
        return { ...prev, holdings, compareTickers };
      });
      if (tickers.length > 0) void refreshMarketQuotes(tickers);
      return incoming.length;
    },
    [canEditFinancials, refreshMarketQuotes]
  );

  const importTrades = useCallback(
    (newTrades: TradeRecord[]): number => {
      if (!canEditFinancials || newTrades.length === 0) return 0;
      const discovered = Array.from(
        new Set(newTrades.map((t) => t.ticker.trim().toUpperCase()).filter(Boolean))
      );
      let inserted = 0;
      setState((prev) => {
        const seen = new Set(
          prev.trades.map(
            (t) => `${t.executed_on}|${t.ticker}|${t.side}|${t.quantity}|${t.unit_price_brl.toFixed(4)}`
          )
        );
        const unique: TradeRecord[] = [];
        for (const t of newTrades) {
          const fp = `${t.executed_on}|${t.ticker}|${t.side}|${t.quantity}|${t.unit_price_brl.toFixed(4)}`;
          if (seen.has(fp)) continue;
          seen.add(fp);
          unique.push(t);
        }
        inserted = unique.length;
        const mergedTrades = [...unique, ...prev.trades];
        const priceLookup: Record<string, number> = {};
        for (const s of prev.marketSnapshots) {
          if (s.close_price_brl > 0) priceLookup[s.ticker] = s.close_price_brl;
        }
        const { holdings: derived, enrichedTrades } = deriveHoldingsFromTrades(mergedTrades, priceLookup);
        const manual = prev.holdings.filter((h) => !derived.some((d) => d.ticker === h.ticker));
        const holdings = [...derived, ...manual];
        const compareTickers = Array.from(new Set([...prev.compareTickers, ...discovered])).slice(0, 6);
        vaultRef.current?.replaceTrades(enrichedTrades);
        vaultRef.current?.replaceHoldings(holdings);
        vaultRef.current?.saveCompareTickers(compareTickers);
        return { ...prev, trades: enrichedTrades, holdings, compareTickers };
      });
      if (discovered.length > 0) void refreshMarketQuotes(discovered);
      return inserted;
    },
    [canEditFinancials, refreshMarketQuotes]
  );

  const setCompareTickers = useCallback((compareTickers: string[]) => {
    vaultRef.current?.saveCompareTickers(compareTickers);
    setState((prev) => ({ ...prev, compareTickers }));
  }, []);

  const updateWorkspaceSettings = useCallback(
    (patch: Partial<VaultStateSnapshot["meta"]>) => {
      if (!canEditFinancials) return;
      setState((prev) => {
        const meta = { ...prev.meta, ...patch, updatedAt: new Date().toISOString() };
        vaultRef.current?.saveMeta(meta);
        return { ...prev, meta };
      });
    },
    [canEditFinancials]
  );

  const switchCloudWorkspace = useCallback(async (_workspaceId: string) => undefined, []);

  const createCloudWorkspace = useCallback(
    async (name: string): Promise<{ ok: boolean; error?: string }> => {
      const clean = name.trim();
      if (!clean) return { ok: false, error: "Workspace name is required." };
      updateWorkspaceSettings({ name: clean });
      return { ok: true };
    },
    [updateWorkspaceSettings]
  );

  const inviteCloudMember = useCallback(
    async (email: string, role: WorkspaceRole): Promise<{ ok: boolean; error?: string }> => {
      const cleanEmail = email.trim().toLowerCase();
      if (!cleanEmail) return { ok: false, error: "Email or reviewer label is required." };
      const member: WorkspaceMember = {
        id: `mem-${Date.now()}`,
        name: cleanEmail.split("@")[0] || cleanEmail,
        email: cleanEmail,
        role,
        status: "active",
      };
      setState((prev) => {
        const members = [...prev.members.filter((m) => m.email !== cleanEmail), member];
        vaultRef.current?.saveMembers(members);
        return { ...prev, members };
      });
      return { ok: true };
    },
    []
  );

  const recordDecision = useCallback(
    (params: {
      title: string;
      category: DecisionEntry["category"];
      ticker?: string;
      amount_brl: number;
      reference_price_brl?: number;
      finance_traffic_light: CashflowSummary["finance_health_status"];
      review_verdict: AnalyticalVerdict;
      review_score: number;
      review_rationale: string;
      personal_decision: PersonalDecisionOutcome;
      personal_notes: string;
    }): DecisionEntry => {
      const entry: DecisionEntry = {
        id: `dec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title: params.title,
        category: params.category,
        ticker: params.ticker,
        amount_brl: params.amount_brl,
        reference_price_brl: params.reference_price_brl,
        finance_traffic_light: params.finance_traffic_light ?? "RED",
        review_verdict: params.review_verdict,
        review_score: params.review_score,
        review_rationale: params.review_rationale,
        personal_decision: params.personal_decision,
        personal_notes: params.personal_notes,
        aligned_with_review: isAlignedWithReview(params.review_verdict, params.personal_decision),
        payload_sha256: sha256Hex({
          title: params.title,
          amount_brl: params.amount_brl,
          verdict: params.review_verdict,
          decision: params.personal_decision,
        }),
        created_at: new Date().toISOString(),
      };
      setState((prev) => {
        const decisions = [entry, ...prev.decisions];
        vaultRef.current?.saveDecisions(decisions);
        return { ...prev, decisions };
      });
      return entry;
    },
    []
  );

  const removeDecision = useCallback((id: string) => {
    setState((prev) => {
      const decisions = prev.decisions.filter((d) => d.id !== id);
      vaultRef.current?.saveDecisions(decisions);
      return { ...prev, decisions };
    });
  }, []);

  const createTradeProposal = useCallback(
    async (params: {
      title: string;
      proposal_type: TradeProposal["proposal_type"];
      ticker?: string;
      side: TradeProposal["side"];
      proposed_amount_brl: number;
      entry_price_brl?: number;
      target_price_brl?: number;
      stop_loss_brl?: number;
      thesis_notes: string;
    }): Promise<{ ok: boolean; proposal?: TradeProposal; error?: string }> => {
      const light = pipelineReport.gold.finance_traffic_light;
      const hash = sha256Hex(params);
      const localProp: TradeProposal = {
        id: `prop-${Date.now()}`,
        workspace_id: stateRef.current.meta.cloudWorkspaceId ?? undefined,
        author_email: user?.email || "local-vault",
        title: params.title,
        proposal_type: params.proposal_type,
        ticker: params.ticker?.trim().toUpperCase(),
        side: params.side,
        proposed_amount_brl: params.proposed_amount_brl,
        entry_price_brl: params.entry_price_brl,
        target_price_brl: params.target_price_brl,
        stop_loss_brl: params.stop_loss_brl,
        thesis_notes: params.thesis_notes,
        budget_traffic_light: light,
        status: "open",
        payload_sha256: hash,
        votes: [],
        created_at: new Date().toISOString(),
      };

      setState((prev) => {
        const proposals = [localProp, ...prev.proposals];
        vaultRef.current?.saveProposals(proposals);
        return { ...prev, proposals };
      });
      return { ok: true, proposal: localProp };
    },
    [pipelineReport.gold.finance_traffic_light, user]
  );

  const voteOnProposal = useCallback(
    async (params: { proposalId: string; verdict: ReviewerVerdict; rationale: string }) => {
      const prop = stateRef.current.proposals.find((p) => p.id === params.proposalId);
      if (!prop) return { ok: false, error: "Proposal not found." };
      const prevHash = prop.votes[prop.votes.length - 1]?.signature_hash || "GENESIS";
      const actorEmail = user?.email || "local-reviewer";
      const sig = computeChainedVoteHash({
        previousHash: prevHash,
        payloadSha256: prop.payload_sha256,
        actorEmail,
        verdict: params.verdict,
        rationale: params.rationale,
      });

      const vote = {
        id: `vote-${Date.now()}`,
        voter_email: actorEmail,
        voter_name: user?.name || actorEmail.split("@")[0],
        voter_role: stateRef.current.meta.activeRole,
        verdict: params.verdict,
        rationale: params.rationale,
        previous_hash: prevHash,
        signature_hash: sig,
        created_at: new Date().toISOString(),
      };

      setState((prev) => {
        const proposals = prev.proposals.map((p) =>
          p.id === prop.id ? { ...p, votes: [...p.votes, vote] } : p
        );
        vaultRef.current?.saveProposals(proposals);
        return { ...prev, proposals };
      });
      return { ok: true };
    },
    [user]
  );

  const createSharedSnapshot = useCallback(
    async (params: {
      structureType: SharedSnapshot["structure_type"];
      privacyMode: PrivacyMode;
      ttlHours: number;
      linkedProposalId?: string | null;
    }) => {
      const clampedTtl = Math.min(tierLimits.maxShareTtlHours, params.ttlHours);
      const expiresAt = new Date(Date.now() + clampedTtl * 3600 * 1000).toISOString();
      const rawPayload = {
        workspace_name: stateRef.current.meta.name,
        structure_type: params.structureType,
        expires_at: expiresAt,
        allow_reviewer_feedback: true,
        cashflow_summary: cashflowSummary,
        holdings: stateRef.current.holdings,
        decisions: stateRef.current.decisions.slice(0, 10),
        portfolio_score_summary: {
          total_assets: stateRef.current.holdings.length,
          emergency_months:
            cashflowSummary.monthly_essential_expenses_brl > 0
              ? Number(
                  (
                    cashflowSummary.liquid_emergency_reserve_brl /
                    cashflowSummary.monthly_essential_expenses_brl
                  ).toFixed(1)
                )
              : 0,
        },
      };
      const { fragment, pkg, shareUrl } = encodeStatelessShareFragment({
        workspaceName: stateRef.current.meta.name,
        privacyMode: params.privacyMode,
        payload: rawPayload,
      });

      const snapshot: SharedSnapshot = {
        token: `#${fragment}`,
        workspace_name: pkg.workspace_name,
        structure_type: params.structureType,
        privacy_mode: pkg.privacy_mode,
        expires_at: expiresAt,
        payload_sha256: pkg.payload_sha256,
        frozen_payload: pkg.payload,
        allow_reviewer_feedback: true,
        linked_proposal_id: params.linkedProposalId ?? null,
        persisted_cloud: false,
        reviews: [],
      };

      setState((prev) => {
        const snapshots = [snapshot, ...prev.snapshots].slice(0, 20);
        vaultRef.current?.saveSnapshots(snapshots);
        return { ...prev, snapshots };
      });
      return { snapshot, url: shareUrl };
    },
    [cashflowSummary, tierLimits.maxShareTtlHours]
  );

  const buildSwanGoExport = useCallback(
    (privacyMode: PrivacyMode): SwanGoPackageV1 => {
      return exportSwanGoPackage({
        workspaceName: stateRef.current.meta.name,
        privacyMode,
        payload: {
          workspace_name: stateRef.current.meta.name,
          exported_by: user?.email || "local-vault",
          cashflow_summary: cashflowSummary,
          accounts: stateRef.current.accounts,
          envelopes: stateRef.current.envelopes,
          bills: stateRef.current.bills,
          goals: stateRef.current.goals,
          entries: stateRef.current.entries,
          holdings: stateRef.current.holdings,
          trades: stateRef.current.trades,
          decisions: stateRef.current.decisions,
        },
      });
    },
    [cashflowSummary, user?.email]
  );

  const importSwanGoPackage = useCallback(
    (pkg: SwanGoPackageV1): { ok: boolean; message: string } => {
      const check = verifySwanGoPackage(pkg);
      if (!check.valid) {
        return {
          ok: false,
          message:
            lang === "pt"
              ? "Arquivo inválido: backup alterado ou corrompido (SHA-256 divergente)."
              : "Invalid file: backup modified or corrupted (SHA-256 mismatch).",
        };
      }
      if (pkg.privacy_mode !== "full_brl") {
        return {
          ok: false,
          message:
            lang === "pt"
              ? "Use um backup salvo no modo Valores Completos (R$) para restaurar saldos reais."
              : "Use a backup saved in Full Values (R$) mode to restore real balances.",
        };
      }
      const p = pkg.payload as {
        accounts?: FinancialAccount[];
        envelopes?: BudgetEnvelope[];
        bills?: RecurringBill[];
        goals?: SavingsGoal[];
        entries?: CashflowEntry[];
        holdings?: PortfolioHolding[];
        trades?: TradeRecord[];
        decisions?: DecisionEntry[];
      };
      const v = vaultRef.current!;
      for (const a of p.accounts ?? []) v.upsertAccount(a);
      for (const env of p.envelopes ?? []) v.upsertEnvelope(env);
      for (const b of p.bills ?? []) v.upsertBill(b);
      for (const g of p.goals ?? []) v.upsertGoal(g);
      if (Array.isArray(p.entries)) v.replaceCashflowEntries(p.entries);
      if (Array.isArray(p.holdings)) v.replaceHoldings(p.holdings);
      if (Array.isArray(p.trades)) v.replaceTrades(p.trades);
      if (Array.isArray(p.decisions)) v.saveDecisions(p.decisions);
      setState(v.loadAll());
      return {
        ok: true,
        message:
          lang === "pt"
            ? `Backup "${pkg.workspace_name}" restaurado com SHA-256 verificado.`
            : `Backup "${pkg.workspace_name}" restored with verified SHA-256.`,
      };
    },
    [lang]
  );

  const toggleAcademyLesson = useCallback((lessonId: string) => {
    setState((prev) => {
      const exists = prev.academyProgress.completedLessonIds.includes(lessonId);
      const completedLessonIds = exists
        ? prev.academyProgress.completedLessonIds.filter((id) => id !== lessonId)
        : [...prev.academyProgress.completedLessonIds, lessonId];
      const academyProgress = { ...prev.academyProgress, completedLessonIds };
      vaultRef.current?.saveAcademyProgress(academyProgress);
      return { ...prev, academyProgress };
    });
  }, []);

  const toggleSecurityChecklistItem = useCallback((itemId: string) => {
    setState((prev) => {
      const exists = prev.academyProgress.checkedSecurityIds.includes(itemId);
      const checkedSecurityIds = exists
        ? prev.academyProgress.checkedSecurityIds.filter((id) => id !== itemId)
        : [...prev.academyProgress.checkedSecurityIds, itemId];
      const academyProgress = { ...prev.academyProgress, checkedSecurityIds };
      vaultRef.current?.saveAcademyProgress(academyProgress);
      return { ...prev, academyProgress };
    });
  }, []);

  const answerAcademyQuiz = useCallback((questionId: string, optionIndex: number) => {
    setState((prev) => {
      const academyProgress = {
        ...prev.academyProgress,
        quizAnswers: { ...prev.academyProgress.quizAnswers, [questionId]: optionIndex },
      };
      vaultRef.current?.saveAcademyProgress(academyProgress);
      return { ...prev, academyProgress };
    });
  }, []);

  const consumeReportCredit = useCallback((): boolean => {
    const used = stateRef.current.meta.reportsUsedThisMonth;
    if (used >= tierLimits.reportsMonthlyLimit) return false;
    updateWorkspaceSettings({ reportsUsedThisMonth: used + 1 });
    return true;
  }, [tierLimits.reportsMonthlyLimit, updateWorkspaceSettings]);

  const clearWorkspaceData = useCallback(() => {
    vaultRef.current?.clearAllUserData();
    setMerchantPriors([]);
    setState((prev) => ({
      ...prev,
      meta: buildEmptyWorkspaceMeta(),
      accounts: [],
      envelopes: [],
      bills: [],
      goals: [],
      entries: [],
      holdings: [],
      trades: [],
      decisions: [],
      proposals: [],
      snapshots: [],
    }));
  }, []);

  const reportsRemainingRuns = Math.max(
    0,
    tierLimits.reportsMonthlyLimit - state.meta.reportsUsedThisMonth
  );

  // Guard unused import reference
  void evaluateAnalyticalDecision;

  return (
    <VaultContext.Provider
      value={{
        ...state,
        hydrated,
        hasUserData,
        cashflowSummary,
        pipelineReport,
        runway12m,
        cardCycles,
        envelopeEvals,
        upcomingBills,
        recurringBurn,
        recurringCandidates,
        goalProjections,
        marketCatalog,
        pipelineHealth,
        cloudWorkspaces,
        cloudSyncStatus,
        canEditFinancials,
        reportsRemainingRuns,
        merchantPriors,
        sankeyData,
        heatmapData,
        varianceData,
        healthAndNetWorth,
        moneyLeaks,
        learnCategoryFeedback,
        getVaultInstance: () => vaultRef.current,
        upsertAccount,
        deleteAccount,
        upsertEnvelope,
        deleteEnvelope,
        upsertBill,
        deleteBill,
        markBillPaid,
        upsertGoal,
        deleteGoal,
        addCashflowEntry,
        addInstallmentCashflowEntries,
        importCashflowEntries,
        removeCashflowEntry,
        addOrUpdateHolding,
        removeHolding,
        importHoldings,
        importTrades,
        setCompareTickers,
        updateWorkspaceSettings,
        refreshMarketQuotes,
        reloadMarketsDetailed,
        lastMarketReloadAt,
        syncNow,
        switchCloudWorkspace,
        createCloudWorkspace,
        inviteCloudMember,
        recordDecision,
        removeDecision,
        createTradeProposal,
        voteOnProposal,
        createSharedSnapshot,
        buildSwanGoExport,
        importSwanGoPackage,
        toggleAcademyLesson,
        toggleSecurityChecklistItem,
        answerAcademyQuiz,
        consumeReportCredit,
        clearWorkspaceData,
      }}
    >
      {children}
    </VaultContext.Provider>
  );
}

export function useVault() {
  const ctx = useContext(VaultContext);
  if (!ctx) throw new Error("useVault must be used inside VaultProvider");
  return ctx;
}
