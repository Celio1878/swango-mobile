import { EMPTY_MACRO_BENCHMARKS } from "../engines/catalog";
import type { AcademyProgressState } from "../engines/academy/types";
import { buildDefaultAcademyProgress } from "../engines/academy/simulators";
import type {
  AiChatMessage,
  AiRuntimeSettings,
  AssetClass,
  B3AssetSnapshot,
  BudgetEnvelope,
  CashflowEntry,
  DecisionEntry,
  FinancialAccount,
  InstalledAiModelRecord,
  MacroBenchmarks,
  MerchantCategoryPrior,
  PortfolioHolding,
  RecurringBill,
  SavingsGoal,
  SharedSnapshot,
  TradeProposal,
  TradeRecord,
  WorkspaceMember,
  WorkspaceRole,
} from "../engines/types";
import type { SqliteDriver } from "./sqliteTypes";

export interface VaultWorkspaceMeta {
  id: string;
  name: string;
  cloudWorkspaceId: string | null;
  activeRole: WorkspaceRole;
  emergencyTargetMonths: number;
  targetAllocationPct: Record<AssetClass, number>;
  riskProfile: "conservative" | "moderate" | "aggressive";
  liquidReserveManualBrl: number;
  availableCheckingManualBrl: number;
  creditCardLimitManualBrl: number;
  creditCardUsedManualBrl: number;
  monthlyExistingInstallmentsBrl: number;
  hasRevolvingDebtManual: boolean;
  planTier: "free" | "pro";
  reportsUsedThisMonth: number;
  reportsMonthKey: string;
  updatedAt: string;
}

export interface VaultStateSnapshot {
  meta: VaultWorkspaceMeta;
  accounts: FinancialAccount[];
  envelopes: BudgetEnvelope[];
  bills: RecurringBill[];
  goals: SavingsGoal[];
  entries: CashflowEntry[];
  holdings: PortfolioHolding[];
  trades: TradeRecord[];
  marketSnapshots: B3AssetSnapshot[];
  macroBenchmarks: MacroBenchmarks;
  decisions: DecisionEntry[];
  proposals: TradeProposal[];
  snapshots: SharedSnapshot[];
  members: WorkspaceMember[];
  compareTickers: string[];
  academyProgress: AcademyProgressState;
}

export function currentMonthKey(date: Date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

export function buildEmptyWorkspaceMeta(): VaultWorkspaceMeta {
  return {
    id: "local-default",
    name: "SwanGo Vault",
    cloudWorkspaceId: null,
    activeRole: "owner",
    emergencyTargetMonths: 6,
    targetAllocationPct: {
      STOCK: 40,
      FII: 30,
      ETF: 15,
      BDR: 15,
      CRYPTO: 0,
      US_STOCK: 0,
    },
    riskProfile: "moderate",
    liquidReserveManualBrl: 0,
    availableCheckingManualBrl: 0,
    creditCardLimitManualBrl: 0,
    creditCardUsedManualBrl: 0,
    monthlyExistingInstallmentsBrl: 0,
    hasRevolvingDebtManual: false,
    planTier: "free",
    reportsUsedThisMonth: 0,
    reportsMonthKey: currentMonthKey(),
    updatedAt: new Date().toISOString(),
  };
}

const SCHEMA_SQL = `
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS workspace_meta (
  id TEXT PRIMARY KEY,
  json_data TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS financial_accounts (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  account_type TEXT NOT NULL,
  institution TEXT NOT NULL,
  balance_brl REAL NOT NULL DEFAULT 0,
  credit_limit_brl REAL NOT NULL DEFAULT 0,
  closing_day INTEGER,
  due_day INTEGER,
  is_liquid_reserve INTEGER NOT NULL DEFAULT 0,
  has_revolving_debt INTEGER NOT NULL DEFAULT 0,
  color_hex TEXT NOT NULL,
  icon_name TEXT NOT NULL,
  archived_at TEXT,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS budget_envelopes (
  id TEXT PRIMARY KEY,
  category TEXT NOT NULL,
  monthly_limit_brl REAL NOT NULL,
  is_essential INTEGER NOT NULL DEFAULT 0,
  color_hex TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS recurring_bills (
  id TEXT PRIMARY KEY,
  account_id TEXT,
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  amount_brl REAL NOT NULL,
  entry_type TEXT NOT NULL,
  cadence TEXT NOT NULL,
  due_day INTEGER NOT NULL,
  is_essential INTEGER NOT NULL DEFAULT 1,
  auto_remind_days INTEGER NOT NULL DEFAULT 3,
  last_paid_month TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS savings_goals (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  target_amount_brl REAL NOT NULL,
  current_amount_brl REAL NOT NULL DEFAULT 0,
  monthly_contribution_brl REAL NOT NULL DEFAULT 0,
  target_date TEXT,
  yield_benchmark TEXT NOT NULL DEFAULT 'cdi',
  color_hex TEXT NOT NULL,
  icon_name TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS cashflow_entries (
  id TEXT PRIMARY KEY,
  account_id TEXT,
  entry_type TEXT NOT NULL,
  category TEXT NOT NULL,
  description TEXT NOT NULL,
  amount_brl REAL NOT NULL,
  is_essential INTEGER NOT NULL DEFAULT 0,
  competence_month TEXT NOT NULL,
  occurred_on TEXT NOT NULL,
  source_type TEXT NOT NULL,
  verification_status TEXT NOT NULL,
  installment_group_id TEXT,
  installment_index INTEGER,
  installment_total INTEGER,
  receipt_thumbnail_uri TEXT
);

CREATE TABLE IF NOT EXISTS portfolio_holdings (
  ticker TEXT PRIMARY KEY,
  json_data TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS portfolio_trades (
  id TEXT PRIMARY KEY,
  executed_on TEXT NOT NULL,
  json_data TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS market_cache (
  ticker TEXT PRIMARY KEY,
  json_data TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS kv_store (
  key TEXT PRIMARY KEY,
  json_data TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sync_outbox (
  id TEXT PRIMARY KEY,
  entity_type TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS merchant_category_priors (
  token TEXT NOT NULL,
  category TEXT NOT NULL,
  is_essential INTEGER NOT NULL DEFAULT 0,
  weight REAL NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (token, category)
);

CREATE TABLE IF NOT EXISTS installed_ai_models (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  label TEXT NOT NULL,
  filename TEXT NOT NULL,
  file_uri TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  sha256 TEXT NOT NULL,
  installed_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS ai_chat_messages (
  id TEXT PRIMARY KEY,
  role TEXT NOT NULL,
  content TEXT NOT NULL,
  provider TEXT NOT NULL,
  created_at TEXT NOT NULL
);
`;

export class LocalSwanGoVault {
  private readonly db: SqliteDriver;

  constructor(driver: SqliteDriver) {
    this.db = driver;
    this.db.execSync(SCHEMA_SQL);
  }

  private getKv<T>(key: string, fallback: T): T {
    const row = this.db.getFirstSync<{ json_data: string }>(
      "SELECT json_data FROM kv_store WHERE key = ?",
      [key]
    );
    if (!row) return fallback;
    try {
      return JSON.parse(row.json_data) as T;
    } catch {
      return fallback;
    }
  }

  private setKv(key: string, value: unknown): void {
    this.db.runSync(
      "INSERT OR REPLACE INTO kv_store (key, json_data, updated_at) VALUES (?, ?, ?)",
      [key, JSON.stringify(value), new Date().toISOString()]
    );
  }

  loadAll(): VaultStateSnapshot {
    const metaRow = this.db.getFirstSync<{ json_data: string }>(
      "SELECT json_data FROM workspace_meta WHERE id = 'local-default'"
    );
    const meta: VaultWorkspaceMeta = metaRow
      ? { ...buildEmptyWorkspaceMeta(), ...(JSON.parse(metaRow.json_data) as Partial<VaultWorkspaceMeta>) }
      : buildEmptyWorkspaceMeta();

    const monthNow = currentMonthKey();
    if (meta.reportsMonthKey !== monthNow) {
      meta.reportsMonthKey = monthNow;
      meta.reportsUsedThisMonth = 0;
    }

    const accountRows = this.db.getAllSync<{
      id: string;
      name: string;
      account_type: FinancialAccount["account_type"];
      institution: string;
      balance_brl: number;
      credit_limit_brl: number;
      closing_day: number | null;
      due_day: number | null;
      is_liquid_reserve: number;
      has_revolving_debt: number;
      color_hex: string;
      icon_name: string;
      archived_at: string | null;
      updated_at: string;
    }>("SELECT * FROM financial_accounts WHERE archived_at IS NULL ORDER BY updated_at DESC");

    const accounts: FinancialAccount[] = accountRows.map((r) => ({
      ...r,
      is_liquid_reserve: r.is_liquid_reserve === 1,
      has_revolving_debt: r.has_revolving_debt === 1,
    }));

    const envRows = this.db.getAllSync<{
      id: string;
      category: string;
      monthly_limit_brl: number;
      is_essential: number;
      color_hex: string;
    }>("SELECT * FROM budget_envelopes ORDER BY category ASC");
    const envelopes: BudgetEnvelope[] = envRows.map((r) => ({
      ...r,
      is_essential: r.is_essential === 1,
    }));

    const billRows = this.db.getAllSync<{
      id: string;
      account_id: string | null;
      title: string;
      category: string;
      amount_brl: number;
      entry_type: RecurringBill["entry_type"];
      cadence: RecurringBill["cadence"];
      due_day: number;
      is_essential: number;
      auto_remind_days: number;
      last_paid_month: string | null;
      is_active: number;
      updated_at: string;
    }>("SELECT * FROM recurring_bills ORDER BY due_day ASC");
    const bills: RecurringBill[] = billRows.map((r) => ({
      ...r,
      is_essential: r.is_essential === 1,
      is_active: r.is_active === 1,
    }));

    const goals = this.db.getAllSync<SavingsGoal>(
      "SELECT * FROM savings_goals ORDER BY updated_at DESC"
    );

    const entryRows = this.db.getAllSync<{
      id: string;
      account_id: string | null;
      entry_type: CashflowEntry["entry_type"];
      category: string;
      description: string;
      amount_brl: number;
      is_essential: number;
      competence_month: string;
      occurred_on: string;
      source_type: CashflowEntry["source_type"];
      verification_status: CashflowEntry["verification_status"];
      installment_group_id: string | null;
      installment_index: number | null;
      installment_total: number | null;
      receipt_thumbnail_uri: string | null;
    }>("SELECT * FROM cashflow_entries ORDER BY occurred_on DESC, rowid DESC LIMIT 800");
    const entries: CashflowEntry[] = entryRows.map((r) => ({
      ...r,
      is_essential: r.is_essential === 1,
    }));

    const holdings = this.db
      .getAllSync<{ json_data: string }>("SELECT json_data FROM portfolio_holdings")
      .map((r) => JSON.parse(r.json_data) as PortfolioHolding);

    const trades = this.db
      .getAllSync<{ json_data: string }>(
        "SELECT json_data FROM portfolio_trades ORDER BY executed_on DESC LIMIT 1000"
      )
      .map((r) => JSON.parse(r.json_data) as TradeRecord);

    const marketSnapshots = this.db
      .getAllSync<{ json_data: string }>("SELECT json_data FROM market_cache")
      .map((r) => JSON.parse(r.json_data) as B3AssetSnapshot);

    return {
      meta,
      accounts,
      envelopes,
      bills,
      goals,
      entries,
      holdings,
      trades,
      marketSnapshots,
      macroBenchmarks: this.getKv<MacroBenchmarks>("macro_benchmarks", EMPTY_MACRO_BENCHMARKS),
      decisions: this.getKv<DecisionEntry[]>("decisions", []),
      proposals: this.getKv<TradeProposal[]>("proposals", []),
      snapshots: this.getKv<SharedSnapshot[]>("snapshots", []),
      members: this.getKv<WorkspaceMember[]>("members", []),
      compareTickers: this.getKv<string[]>("compare_tickers", []),
      academyProgress: this.getKv<AcademyProgressState>(
        "academy_progress",
        buildDefaultAcademyProgress()
      ),
    };
  }

  saveMeta(meta: VaultWorkspaceMeta): void {
    this.db.runSync(
      "INSERT OR REPLACE INTO workspace_meta (id, json_data, updated_at) VALUES ('local-default', ?, ?)",
      [JSON.stringify(meta), meta.updatedAt]
    );
  }

  upsertAccount(account: FinancialAccount): void {
    this.db.runSync(
      `INSERT OR REPLACE INTO financial_accounts (
        id, name, account_type, institution, balance_brl, credit_limit_brl,
        closing_day, due_day, is_liquid_reserve, has_revolving_debt,
        color_hex, icon_name, archived_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        account.id,
        account.name,
        account.account_type,
        account.institution,
        account.balance_brl,
        account.credit_limit_brl,
        account.closing_day ?? null,
        account.due_day ?? null,
        account.is_liquid_reserve ? 1 : 0,
        account.has_revolving_debt ? 1 : 0,
        account.color_hex,
        account.icon_name,
        account.archived_at ?? null,
        account.updated_at,
      ]
    );
  }

  deleteAccount(id: string): void {
    this.db.runSync("DELETE FROM financial_accounts WHERE id = ?", [id]);
  }

  upsertEnvelope(env: BudgetEnvelope): void {
    this.db.runSync(
      "INSERT OR REPLACE INTO budget_envelopes (id, category, monthly_limit_brl, is_essential, color_hex) VALUES (?, ?, ?, ?, ?)",
      [env.id, env.category, env.monthly_limit_brl, env.is_essential ? 1 : 0, env.color_hex]
    );
  }

  deleteEnvelope(id: string): void {
    this.db.runSync("DELETE FROM budget_envelopes WHERE id = ?", [id]);
  }

  upsertBill(bill: RecurringBill): void {
    this.db.runSync(
      `INSERT OR REPLACE INTO recurring_bills (
        id, account_id, title, category, amount_brl, entry_type,
        cadence, due_day, is_essential, auto_remind_days, last_paid_month, is_active, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        bill.id,
        bill.account_id ?? null,
        bill.title,
        bill.category,
        bill.amount_brl,
        bill.entry_type,
        bill.cadence,
        bill.due_day,
        bill.is_essential ? 1 : 0,
        bill.auto_remind_days,
        bill.last_paid_month ?? null,
        bill.is_active ? 1 : 0,
        bill.updated_at,
      ]
    );
  }

  deleteBill(id: string): void {
    this.db.runSync("DELETE FROM recurring_bills WHERE id = ?", [id]);
  }

  markBillPaidAndLog(billId: string, monthKey: string, paidOnIso: string): CashflowEntry | null {
    let created: CashflowEntry | null = null;
    this.db.withTransactionSync(() => {
      const bill = this.db.getFirstSync<{
        id: string;
        account_id: string | null;
        title: string;
        category: string;
        amount_brl: number;
        entry_type: CashflowEntry["entry_type"];
        is_essential: number;
      }>("SELECT id, account_id, title, category, amount_brl, entry_type, is_essential FROM recurring_bills WHERE id = ?", [billId]);
      if (!bill) return;

      this.db.runSync(
        "UPDATE recurring_bills SET last_paid_month = ?, updated_at = ? WHERE id = ?",
        [monthKey, new Date().toISOString(), billId]
      );

      created = {
        id: `bill-${billId}-${monthKey}-${Date.now()}`,
        account_id: bill.account_id ?? undefined,
        entry_type: bill.entry_type,
        category: bill.category,
        description: bill.title,
        amount_brl: bill.amount_brl,
        is_essential: bill.is_essential === 1,
        competence_month: monthKey,
        occurred_on: paidOnIso,
        source_type: "manual",
        verification_status: "verified",
      };
      this.insertCashflowEntry(created);
    });
    return created;
  }

  upsertGoal(goal: SavingsGoal): void {
    this.db.runSync(
      `INSERT OR REPLACE INTO savings_goals (
        id, title, target_amount_brl, current_amount_brl, monthly_contribution_brl,
        target_date, yield_benchmark, color_hex, icon_name, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        goal.id,
        goal.title,
        goal.target_amount_brl,
        goal.current_amount_brl,
        goal.monthly_contribution_brl,
        goal.target_date ?? null,
        goal.yield_benchmark,
        goal.color_hex,
        goal.icon_name,
        goal.updated_at,
      ]
    );
  }

  deleteGoal(id: string): void {
    this.db.runSync("DELETE FROM savings_goals WHERE id = ?", [id]);
  }

  insertCashflowEntry(entry: CashflowEntry): void {
    this.db.runSync(
      `INSERT OR REPLACE INTO cashflow_entries (
        id, account_id, entry_type, category, description, amount_brl, is_essential,
        competence_month, occurred_on, source_type, verification_status,
        installment_group_id, installment_index, installment_total, receipt_thumbnail_uri
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        entry.id,
        entry.account_id ?? null,
        entry.entry_type,
        entry.category,
        entry.description,
        entry.amount_brl,
        entry.is_essential ? 1 : 0,
        entry.competence_month,
        entry.occurred_on,
        entry.source_type,
        entry.verification_status,
        entry.installment_group_id ?? null,
        entry.installment_index ?? null,
        entry.installment_total ?? null,
        entry.receipt_thumbnail_uri ?? null,
      ]
    );
  }

  replaceCashflowEntries(entries: CashflowEntry[]): void {
    this.db.withTransactionSync(() => {
      this.db.runSync("DELETE FROM cashflow_entries");
      for (const e of entries) this.insertCashflowEntry(e);
    });
  }

  deleteCashflowEntry(id: string): void {
    this.db.runSync("DELETE FROM cashflow_entries WHERE id = ?", [id]);
  }

  replaceHoldings(holdings: PortfolioHolding[]): void {
    this.db.withTransactionSync(() => {
      this.db.runSync("DELETE FROM portfolio_holdings");
      for (const h of holdings) {
        this.db.runSync(
          "INSERT OR REPLACE INTO portfolio_holdings (ticker, json_data) VALUES (?, ?)",
          [h.ticker, JSON.stringify(h)]
        );
      }
    });
  }

  replaceTrades(trades: TradeRecord[]): void {
    this.db.withTransactionSync(() => {
      this.db.runSync("DELETE FROM portfolio_trades");
      for (const t of trades) {
        this.db.runSync(
          "INSERT OR REPLACE INTO portfolio_trades (id, executed_on, json_data) VALUES (?, ?, ?)",
          [t.id, t.executed_on, JSON.stringify(t)]
        );
      }
    });
  }

  upsertMarketSnapshots(assets: B3AssetSnapshot[]): void {
    const now = new Date().toISOString();
    this.db.withTransactionSync(() => {
      for (const a of assets) {
        this.db.runSync(
          "INSERT OR REPLACE INTO market_cache (ticker, json_data, updated_at) VALUES (?, ?, ?)",
          [a.ticker, JSON.stringify(a), now]
        );
      }
    });
  }

  saveMacroBenchmarks(macro: MacroBenchmarks): void {
    this.setKv("macro_benchmarks", macro);
  }

  saveDecisions(decisions: DecisionEntry[]): void {
    this.setKv("decisions", decisions);
  }

  saveProposals(proposals: TradeProposal[]): void {
    this.setKv("proposals", proposals);
  }

  saveSnapshots(snapshots: SharedSnapshot[]): void {
    this.setKv("snapshots", snapshots);
  }

  saveMembers(members: WorkspaceMember[]): void {
    this.setKv("members", members);
  }

  saveCompareTickers(tickers: string[]): void {
    this.setKv("compare_tickers", tickers);
  }

  saveAcademyProgress(progress: AcademyProgressState): void {
    this.setKv("academy_progress", progress);
  }

  enqueueSync(entityType: string, payload: unknown): void {
    this.db.runSync(
      "INSERT INTO sync_outbox (id, entity_type, payload_json, created_at) VALUES (?, ?, ?, ?)",
      [
        `out-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        entityType,
        JSON.stringify(payload),
        new Date().toISOString(),
      ]
    );
  }

  countPendingSync(): number {
    const row = this.db.getFirstSync<{ c: number }>("SELECT COUNT(*) as c FROM sync_outbox");
    return row?.c ?? 0;
  }

  clearSyncOutbox(): void {
    this.db.runSync("DELETE FROM sync_outbox");
  }

  listMerchantPriors(): MerchantCategoryPrior[] {
    const rows = this.db.getAllSync<{
      token: string;
      category: string;
      is_essential: number;
      weight: number;
      updated_at: string;
    }>("SELECT * FROM merchant_category_priors ORDER BY weight DESC");
    return rows.map((r) => ({
      ...r,
      is_essential: r.is_essential === 1,
    }));
  }

  upsertMerchantPriors(priors: MerchantCategoryPrior[]): void {
    if (priors.length === 0) return;
    this.db.withTransactionSync(() => {
      for (const p of priors) {
        this.db.runSync(
          `INSERT OR REPLACE INTO merchant_category_priors
           (token, category, is_essential, weight, updated_at)
           VALUES (?, ?, ?, ?, ?)`,
          [p.token, p.category, p.is_essential ? 1 : 0, p.weight, p.updated_at]
        );
      }
    });
  }

  listInstalledAiModels(): InstalledAiModelRecord[] {
    return this.db.getAllSync<InstalledAiModelRecord>(
      "SELECT * FROM installed_ai_models ORDER BY installed_at DESC"
    );
  }

  upsertInstalledAiModel(model: InstalledAiModelRecord): void {
    this.db.runSync(
      `INSERT OR REPLACE INTO installed_ai_models
       (id, kind, label, filename, file_uri, size_bytes, sha256, installed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        model.id,
        model.kind,
        model.label,
        model.filename,
        model.file_uri,
        model.size_bytes,
        model.sha256,
        model.installed_at,
      ]
    );
  }

  removeInstalledAiModel(id: string): void {
    this.db.runSync("DELETE FROM installed_ai_models WHERE id = ?", [id]);
  }

  listAiChatMessages(limit = 50): AiChatMessage[] {
    const rows = this.db.getAllSync<AiChatMessage>(
      "SELECT * FROM ai_chat_messages ORDER BY created_at DESC LIMIT ?",
      [limit]
    );
    return rows.reverse();
  }

  appendAiChatMessage(msg: AiChatMessage): void {
    this.db.runSync(
      `INSERT OR REPLACE INTO ai_chat_messages (id, role, content, provider, created_at)
       VALUES (?, ?, ?, ?, ?)`,
      [msg.id, msg.role, msg.content, msg.provider, msg.created_at]
    );
  }

  clearAiChatMessages(): void {
    this.db.runSync("DELETE FROM ai_chat_messages");
  }

  loadAiSettings(): AiRuntimeSettings {
    const todayKey = new Date().toISOString().slice(0, 10);
    const defaults: AiRuntimeSettings = {
      preferredBackend: "auto",
      activeLlmId: null,
      activeVisionId: null,
      activeMmprojId: null,
      aiChatsUsedToday: 0,
      aiChatDayKey: todayKey,
    };
    const stored = this.getKv<Partial<AiRuntimeSettings>>("ai_settings", {});
    const merged: AiRuntimeSettings = { ...defaults, ...stored };
    if (merged.aiChatDayKey !== todayKey) {
      merged.aiChatDayKey = todayKey;
      merged.aiChatsUsedToday = 0;
    }
    return merged;
  }

  saveAiSettings(settings: AiRuntimeSettings): void {
    this.setKv("ai_settings", settings);
  }

  clearAllUserData(): void {
    this.db.withTransactionSync(() => {
      this.db.runSync("DELETE FROM workspace_meta");
      this.db.runSync("DELETE FROM financial_accounts");
      this.db.runSync("DELETE FROM budget_envelopes");
      this.db.runSync("DELETE FROM recurring_bills");
      this.db.runSync("DELETE FROM savings_goals");
      this.db.runSync("DELETE FROM cashflow_entries");
      this.db.runSync("DELETE FROM portfolio_holdings");
      this.db.runSync("DELETE FROM portfolio_trades");
      this.db.runSync("DELETE FROM sync_outbox");
      this.db.runSync("DELETE FROM merchant_category_priors");
      this.db.runSync("DELETE FROM ai_chat_messages");
      this.db.runSync("DELETE FROM kv_store WHERE key IN ('decisions','proposals','snapshots','members','compare_tickers')");
    });
  }
}
