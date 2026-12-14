export type AssetClass = 'STOCK' | 'FII' | 'ETF' | 'BDR' | 'CRYPTO' | 'US_STOCK';
export type SwanGoPlanId = 'pro_monthly' | 'pro_annual';
export type WorkspaceRole = 'owner' | 'editor' | 'viewer' | 'reviewer';
export type PrivacyMode = 'full_brl' | 'percentage_masked' | 'scores_only';
export type VerificationStatus = 'pending' | 'verified' | 'flagged' | 'rejected';
export type VerificationAction = 'submitted' | 'commented' | 'verified' | 'flagged' | 'rejected';
export type ReviewerVerdict = 'APPROVE' | 'CAUTION' | 'REJECT';
export type BuyVerdict =
  | 'STRONG_BUY_FIT'
  | 'CAUTIOUS_FIT'
  | 'HOLD_BUDGET_CONSTRAINED'
  | 'AVOID_RISK_MISMATCH';

export type AccountType = 'checking' | 'brokerage' | 'emergency_reserve' | 'credit_card';
export type BillCadence = 'monthly' | 'weekly' | 'yearly';
export type GoalYieldBenchmark = 'cdi' | 'selic' | 'ipca_plus' | 'none';
export type EnvelopePaceStatus = 'ON_TRACK' | 'WATCH' | 'OVER_BUDGET';

export interface FinancialAccount {
  id: string;
  name: string;
  account_type: AccountType;
  institution: string;
  balance_brl: number;
  credit_limit_brl: number;
  closing_day?: number | null;
  due_day?: number | null;
  is_liquid_reserve: boolean;
  has_revolving_debt: boolean;
  color_hex: string;
  icon_name: string;
  archived_at?: string | null;
  updated_at: string;
}

export interface CreditCardCycleSummary {
  account_id: string;
  account_name: string;
  institution: string;
  credit_limit_brl: number;
  used_brl: number;
  available_brl: number;
  utilization_pct: number;
  closing_day: number;
  due_day: number;
  best_purchase_day: number;
  days_until_close: number;
  days_until_due: number;
  cycle_label: string;
  has_revolving_debt: boolean;
}

export interface BudgetEnvelope {
  id: string;
  category: string;
  monthly_limit_brl: number;
  is_essential: boolean;
  color_hex: string;
}

export interface EnvelopeEvaluation {
  envelope: BudgetEnvelope;
  spent_brl: number;
  remaining_brl: number;
  spent_pct: number;
  month_elapsed_pct: number;
  pace_ratio: number;
  status: EnvelopePaceStatus;
}

export interface RecurringBill {
  id: string;
  account_id?: string | null;
  title: string;
  category: string;
  amount_brl: number;
  entry_type: 'income' | 'expense';
  cadence: BillCadence;
  due_day: number;
  is_essential: boolean;
  auto_remind_days: number;
  last_paid_month?: string | null;
  is_active: boolean;
  updated_at: string;
}

export interface UpcomingBillItem {
  bill: RecurringBill;
  due_date_iso: string;
  days_until_due: number;
  is_paid_this_month: boolean;
  is_overdue: boolean;
  is_due_soon: boolean;
}

export interface RecurringCandidate {
  description: string;
  category: string;
  average_amount_brl: number;
  occurrences: number;
  suggested_due_day: number;
  is_essential: boolean;
}

export interface SavingsGoal {
  id: string;
  title: string;
  target_amount_brl: number;
  current_amount_brl: number;
  monthly_contribution_brl: number;
  target_date?: string | null;
  yield_benchmark: GoalYieldBenchmark;
  color_hex: string;
  icon_name: string;
  updated_at: string;
}

export interface GoalProjection {
  goal: SavingsGoal;
  progress_pct: number;
  remaining_brl: number;
  effective_annual_rate_pct: number;
  estimated_monthly_yield_brl: number;
  estimated_months_to_target: number | null;
  estimated_completion_month: string | null;
  required_monthly_for_target_date_brl: number | null;
}

export interface WidgetTelemetrySnapshot {
  freeCashFormatted: string;
  surplusFormatted: string;
  trafficLight: FinanceTrafficLight;
  nextBillSummary: string;
  privacyVeiled: boolean;
  updatedAt: string;
}

export interface PricePoint {
  date: string;
  price: number;
}

export interface QuarterlyFundamental {
  quarter: string;
  revenue?: number;
  ebitda?: number;
  net_income?: number;
  distributions?: number;
}

export interface AssetMultiples {
  p_l?: number;
  p_vp?: number;
  ev_ebitda?: number;
  dy_12m_pct: number;
  roe_pct?: number;
  net_margin_pct?: number;
  net_debt_to_ebitda?: number;
  yoy_revenue_growth_pct?: number;
  vacancy_rate_pct?: number;
  monthly_dividend_per_share_brl?: number;
}

export interface AssetRiskMetrics {
  annualized_volatility_pct: number;
  max_drawdown_pct: number;
  sharpe_vs_cdi?: number | null;
  beta_vs_ibov?: number | null;
  var_95_daily_pct?: number | null;
  trading_days_obs: number;
}

export interface SectorPercentiles {
  income_percentile: number;
  quality_percentile: number;
  valuation_percentile: number;
  solvency_percentile: number;
  sector_peer_count: number;
}

export interface PeerCorrelation {
  peer_ticker: string;
  correlation: number;
}

export interface DataProvenance {
  data_source: string;
  last_filing_version: string;
  price_as_of_date?: string | null;
  fundamentals_as_of_date?: string | null;
  transform_engine?: string;
  sla_status?: 'FRESH' | 'STALE' | 'LIVE_FALLBACK' | 'USER_UPLOADED';
}

export interface DataPipelineHealth {
  pipeline_id: string;
  status: 'healthy' | 'degraded' | 'uninitialized';
  tests_passed: number;
  tests_failed: number;
  assets_synced?: number;
  freshness: Record<string, string>;
  updated_at: string;
}

export interface B3AssetSnapshot {
  ticker: string;
  company_name: string;
  sector: string;
  subsector: string;
  asset_class: AssetClass;
  cvm_code?: string;
  cnpj?: string;
  sec_cik?: string;
  close_price_brl: number;
  price_change_1d_pct: number;
  price_change_12m_pct: number;
  price_history_12m: PricePoint[];
  fundamentals_4q: QuarterlyFundamental[];
  multiples: AssetMultiples;
  risk_metrics?: AssetRiskMetrics;
  sector_percentiles?: SectorPercentiles;
  correlations?: PeerCorrelation[];
  provenance?: DataProvenance;
  deterministic_score: number;
  last_cvm_filing_version: string;
  data_source:
    | 'dbt_gold_cache'
    | 'b3_cotahist'
    | 'cvm_open_data'
    | 'crypto_public_feed'
    | 'sec_edgar'
    | 'market_feed'
    | 'user_uploaded';
}

export interface MacroBenchmarks {
  selic_annual_pct: number;
  cdi_annual_pct: number;
  ipca_12m_pct: number;
  ptax_usd_brl: number;
  tesouro_ipca_2035_real_pct: number;
  ibov_12m_change_pct: number;
  source?: 'dbt_gold_cache' | 'bcb_sgs_live' | 'manual' | 'unavailable';
  updated_at?: string;
}

export interface NormalizedAssetSeries {
  ticker: string;
  asset_class: AssetClass;
  normalized_100: PricePoint[];
  total_return_12m_pct: number;
  annualized_volatility_pct: number;
  max_drawdown_pct: number;
  radar_scores: {
    valuation: number;
    profitability: number;
    income: number;
    solvency: number;
    growth: number;
  };
}

export interface AssetCompareResult {
  assets: B3AssetSnapshot[];
  series: NormalizedAssetSeries[];
  macro: MacroBenchmarks;
  best_quality_ticker: string;
  best_income_ticker: string;
  best_valuation_ticker: string;
}

export interface CashflowEntry {
  id: string;
  account_id?: string | null;
  entry_type: 'income' | 'expense';
  category: string;
  description: string;
  amount_brl: number;
  is_essential: boolean;
  competence_month: string;
  occurred_on: string;
  source_type: 'manual' | 'csv_ofx' | 'open_finance';
  verification_status: 'unverified' | 'verified' | 'flagged';
  installment_group_id?: string | null;
  installment_index?: number | null;
  installment_total?: number | null;
  receipt_thumbnail_uri?: string | null;
}

export type PurchaseType =
  | 'consumer_good'
  | 'service_contract'
  | 'vehicle_property'
  | 'b3_asset'
  | 'crypto'
  | 'us_stock';
export type PaymentMethodType = 'cash_pix' | 'credit_installments';
export type FinanceTrafficLight = 'GREEN' | 'YELLOW' | 'RED';
export type PersonalDecisionOutcome = 'APPROVE_BUY' | 'FOLLOW_TRADE' | 'WAIT_SURPLUS' | 'SKIP';
export type AnalyticalVerdict = 'FAVORABLE' | 'CAUTION' | 'HOLD';

export interface DecisionEntry {
  id: string;
  title: string;
  category: 'purchase_budget' | 'trade_possibility' | 'cashflow_control';
  ticker?: string;
  amount_brl: number;
  reference_price_brl?: number;
  finance_traffic_light: FinanceTrafficLight;
  review_verdict: AnalyticalVerdict;
  review_score: number;
  review_rationale: string;
  personal_decision: PersonalDecisionOutcome;
  personal_notes: string;
  aligned_with_review: boolean;
  reviewer_consensus?: ReviewerVerdict;
  payload_sha256: string;
  created_at: string;
}

export interface TradeProposalVote {
  id: string;
  voter_email: string;
  voter_name: string;
  voter_role: WorkspaceRole | 'external';
  verdict: ReviewerVerdict;
  rationale: string;
  previous_hash: string;
  signature_hash: string;
  created_at: string;
}

export interface TradeProposal {
  id: string;
  workspace_id?: string;
  author_email: string;
  title: string;
  proposal_type: 'b3_asset' | 'crypto' | 'us_stock' | 'consumer_purchase';
  ticker?: string;
  side: 'BUY' | 'SELL' | 'REBALANCE';
  proposed_amount_brl: number;
  entry_price_brl?: number;
  target_price_brl?: number;
  stop_loss_brl?: number;
  thesis_notes: string;
  budget_traffic_light: FinanceTrafficLight;
  can_i_buy_snapshot?: Record<string, unknown>;
  risk_impact?: Record<string, unknown>;
  tax_impact?: Record<string, unknown>;
  provenance?: DataProvenance;
  status: 'open' | 'approved' | 'caution' | 'rejected' | 'executed' | 'skipped';
  payload_sha256: string;
  votes: TradeProposalVote[];
  created_at: string;
}

export interface SnapshotReview {
  id: string;
  reviewer_name: string;
  reviewer_email?: string;
  verdict: ReviewerVerdict;
  comment: string;
  previous_hash: string;
  signature_hash: string;
  created_at: string;
}

export interface CloudWorkspaceMeta {
  id: string;
  name: string;
  role: WorkspaceRole;
  plan_tier: 'free' | 'pro';
  member_count: number;
}

export interface CashflowSummary {
  monthly_income_brl: number;
  monthly_essential_expenses_brl: number;
  monthly_lifestyle_expenses_brl: number;
  monthly_investable_surplus_brl: number;
  liquid_emergency_reserve_brl: number;
  emergency_fund_target_months: number;
  has_revolving_debt: boolean;
  available_checking_cash_brl?: number;
  credit_card_limit_brl?: number;
  credit_card_used_brl?: number;
  monthly_existing_installments_brl?: number;
  finance_health_status?: FinanceTrafficLight;
}

export interface PortfolioHolding {
  ticker: string;
  asset_class: AssetClass;
  sector: string;
  quantity: number;
  avg_cost_brl: number;
  current_price_brl: number;
  source_type?: 'manual' | 'b3_xlsx' | 'nota_pdf' | 'us_broker_csv' | 'crypto_csv' | 'open_finance';
}

export interface TradeRecord {
  id: string;
  ticker: string;
  asset_class: AssetClass;
  side: 'BUY' | 'SELL' | 'DIVIDEND' | 'JCP';
  trade_mode: 'swing' | 'day_trade' | 'income';
  quantity: number;
  unit_price_brl: number;
  fees_brl: number;
  executed_on: string;
  realized_pnl_brl?: number;
  source_type: 'manual' | 'b3_xlsx' | 'nota_pdf' | 'us_broker_csv' | 'crypto_csv' | 'open_finance';
}

export interface ChecklistItem {
  key: string;
  label: string;
  passed: boolean;
  impact_points: number;
  detail: string;
}

export interface PaymentMathSummary {
  cash_net_amount_brl: number;
  installments_total_brl: number;
  installments_npv_cdi_brl: number;
  cdi_saved_brl: number;
  recommended_payment: 'CASH_PIX' | 'CREDIT_INSTALLMENTS' | 'DO_NOT_BUY';
  explanation: string;
}

export interface CanIBuyResult {
  ticker: string;
  purchase_type: PurchaseType;
  item_name: string;
  asset_class: AssetClass;
  unit_price_brl: number;
  estimated_shares: number;
  proposed_amount_brl: number;
  affordability_score: number;
  asset_quality_score: number;
  portfolio_fit_score: number;
  total_buy_score: number;
  verdict: BuyVerdict;
  verdict_headline: string;
  finance_traffic_light: FinanceTrafficLight;
  available_cash_after_brl: number;
  available_credit_after_brl: number;
  credit_utilization_after_pct: number;
  income_commitment_after_pct: number;
  monthly_installment_brl: number;
  payment_math: PaymentMathSummary;
  analysis_only_notice: string;
  checklist: ChecklistItem[];
  pre_trade_allocation_pct: Record<AssetClass, number>;
  post_trade_allocation_pct: Record<AssetClass, number>;
  projected_annual_dividend_brl: number;
  projected_monthly_dividend_brl: number;
  emergency_months_after_trade: number;
}

export interface CashflowAnomaly {
  description: string;
  category: string;
  amount_brl: number;
  category_avg_brl: number;
  reason: string;
}

export interface MonthlyRunwayProjection {
  month_offset: number;
  month_label: string;
  committed_installments_brl: number;
  recurring_bills_brl?: number;
  projected_free_cash_brl: number;
  available_credit_brl: number;
  traffic_light: FinanceTrafficLight;
}

export interface CategorySpendSummary {
  category: string;
  total_brl: number;
  share_pct: number;
  is_essential: boolean;
}

export interface DataEngineeringPipelineReport {
  bronze: {
    raw_records_count: number;
    source_checksum_sha256: string;
    ingested_sources: string[];
  };
  silver: {
    valid_records_count: number;
    deduplicated_dropped_count: number;
    installments_detected_count: number;
    anomalies: CashflowAnomaly[];
    data_quality_score: number;
  };
  gold: {
    monthly_runway_12m: MonthlyRunwayProjection[];
    category_breakdown: CategorySpendSummary[];
    finance_traffic_light: FinanceTrafficLight;
    debt_to_income_pct: number;
    credit_utilization_pct: number;
  };
}

export interface DarfResult {
  competence_month: string;
  gross_stock_swing_sales_brl: number;
  swing_stock_exempt_20k: boolean;
  swing_stock_pnl_brl: number;
  day_trade_pnl_brl: number;
  fii_pnl_brl: number;
  etf_bdr_pnl_brl: number;
  irrf_withheld_brl: number;
  tax_due_swing_brl: number;
  tax_due_day_trade_brl: number;
  tax_due_fii_brl: number;
  total_darf_due_brl: number;
  darf_code: string;
  status: 'exempt' | 'pending' | 'loss_carryforward';
  remaining_loss_swing_brl: number;
  remaining_loss_day_trade_brl: number;
  remaining_loss_fii_brl: number;
  notes: string[];
}

export interface WorkspaceMember {
  id: string;
  name: string;
  email: string;
  role: WorkspaceRole;
  status: 'active' | 'pending';
}

export interface SharedSnapshot {
  token: string;
  workspace_name?: string;
  structure_type: 'executive_summary' | 'comparison_matrix' | 'buy_decision_dossier' | 'cashflow_audit';
  privacy_mode: PrivacyMode;
  expires_at: string;
  payload_sha256: string;
  frozen_payload: Record<string, unknown>;
  allow_reviewer_feedback?: boolean;
  linked_proposal_id?: string | null;
  view_count?: number;
  max_views?: number | null;
  persisted_cloud?: boolean;
  reviews?: SnapshotReview[];
}

export interface SwanGoPackageV1 {
  schema_version: 'swango.v1' | 'swangle.v1';
  exported_at: string;
  workspace_name: string;
  privacy_mode: PrivacyMode;
  payload_sha256: string;
  payload: Record<string, unknown>;
}

export interface SwanGoReportData {
  ticker?: string;
  filing_version?: string;
  cached?: boolean;
  verdict?: {
    summary: string;
    conviction_score: number;
    key_takeaways: string[];
  };
  deep_insights?: Array<{
    category: string;
    title: string;
    description: string;
    impact_score: number;
  }>;
  findings?: Array<{
    documentType?: string;
    document_type?: string;
    keyInsights?: string[];
    key_insights?: string[];
    date?: string;
    sourceUrl?: string;
    source_url?: string;
  }>;
  financial_charts?: {
    stock_price_4m: PricePoint[];
    financial_performance_4q: QuarterlyFundamental[];
  };
  model_used?: string;
  critic?: {
    score: number;
    passed: boolean;
  };
}

export type AiBackendPreference = 'auto' | 'on_device' | 'statistical';

export interface MerchantCategoryPrior {
  token: string;
  category: string;
  is_essential: boolean;
  weight: number;
  updated_at: string;
}

export interface InstalledAiModelRecord {
  id: string;
  kind: 'llm' | 'vision' | 'mmproj';
  label: string;
  filename: string;
  file_uri: string;
  size_bytes: number;
  sha256: string;
  installed_at: string;
}

export interface AiChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  provider: string;
  created_at: string;
}

export interface AiRuntimeSettings {
  preferredBackend: AiBackendPreference;
  activeLlmId: string | null;
  activeVisionId: string | null;
  activeMmprojId: string | null;
  aiChatsUsedToday: number;
  aiChatDayKey: string;
}

export interface ReceiptExtractionResult {
  merchant: string;
  amount_brl: number;
  date_iso: string;
  category: string;
  is_essential: boolean;
  installments: number;
  confidence: number;
  raw_text?: string;
  provider: string;
}
