import { Ionicons } from "@expo/vector-icons";
import { FlashList } from "@shopify/flash-list";
import { router } from "expo-router";
import React, { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, Image, Pressable, Text, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { EnvelopeBurnRings } from "../../src/components/skia/EnvelopeBurnRings";
import {
  AppKeyboardToolbar,
  Badge,
  Button,
  Card,
  Chip,
  Input,
  MoneyText,
  ScreenHeader,
  SegmentedControl,
} from "../../src/components/ui";
import { useVault } from "../../src/context/VaultContext";
import { calculateMonthlyDarf } from "../../src/engines/darf";
import type {
  AccountType,
  BillCadence,
  CashflowEntry,
  GoalYieldBenchmark,
} from "../../src/engines/types";
import { currentMonthKey } from "../../src/storage/localVault";
import { formatPct, formatShortDate } from "../../src/lib/formatters";
import { useTheme } from "../../src/theme/ThemeContext";
import { RADII } from "../../src/theme/tokens";

type ControlSegment = "accounts" | "budgets" | "ledger" | "goals" | "darf";

export default function ControlScreen() {
  const { t, i18n } = useTranslation();
  const { theme } = useTheme();
  const c = theme.colors;
  const insets = useSafeAreaInsets();
  const lang: "en" | "pt" = i18n.language?.startsWith("pt") ? "pt" : "en";

  const {
    meta,
    accounts,
    envelopes,
    bills,
    entries,
    trades,
    cardCycles,
    envelopeEvals,
    upcomingBills,
    recurringBurn,
    recurringCandidates,
    goalProjections,
    pipelineReport,
    canEditFinancials,
    upsertAccount,
    deleteAccount,
    upsertEnvelope,
    deleteEnvelope,
    upsertBill,
    deleteBill,
    markBillPaid,
    upsertGoal,
    deleteGoal,
    removeCashflowEntry,
    updateWorkspaceSettings,
  } = useVault();

  const [segment, setSegment] = useState<ControlSegment>("accounts");

  // Account creation form
  const [accName, setAccName] = useState("");
  const [accInst, setAccInst] = useState("");
  const [accType, setAccType] = useState<AccountType>("checking");
  const [accBalance, setAccBalance] = useState("");
  const [accLimit, setAccLimit] = useState("");
  const [accClosingDay, setAccClosingDay] = useState("25");
  const [accDueDay, setAccDueDay] = useState("5");

  // Fallback manual liquidity controls (kept in sync with Web)
  const [manualReserve, setManualReserve] = useState(String(meta.liquidReserveManualBrl || ""));
  const [manualCheckCash, setManualCheckCash] = useState(
    String(meta.availableCheckingManualBrl || "")
  );

  // Envelope creation form
  const [envCat, setEnvCat] = useState("");
  const [envLimit, setEnvLimit] = useState("");
  const [envEssential, setEnvEssential] = useState(true);

  // Bill creation form
  const [billTitle, setBillTitle] = useState("");
  const [billCat, setBillCat] = useState("Moradia");
  const [billAmount, setBillAmount] = useState("");
  const [billDueDay, setBillDueDay] = useState("10");
  const [billCadence, setBillCadence] = useState<BillCadence>("monthly");
  const [billEssential, setBillEssential] = useState(true);

  // Ledger filters
  const [ledgerQuery, setLedgerQuery] = useState("");
  const [ledgerTypeFilter, setLedgerTypeFilter] = useState<"all" | "expense" | "income">("all");

  // Goal creation form
  const [goalTitle, setGoalTitle] = useState("");
  const [goalTarget, setGoalTarget] = useState("");
  const [goalCurrent, setGoalCurrent] = useState("");
  const [goalMonthly, setGoalMonthly] = useState("");
  const [goalBenchmark, setGoalBenchmark] = useState<GoalYieldBenchmark>("cdi");

  // DARF month & carryforward losses
  const [darfMonth, setDarfMonth] = useState(currentMonthKey());
  const [lossSwing, setLossSwing] = useState("");
  const [lossDay, setLossDay] = useState("");
  const [lossFii, setLossFii] = useState("");

  const filteredEntries = useMemo(() => {
    const q = ledgerQuery.trim().toLowerCase();
    return entries.filter((item) => {
      if (ledgerTypeFilter !== "all" && item.entry_type !== ledgerTypeFilter) return false;
      if (!q) return true;
      return (
        item.description.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.occurred_on.includes(q)
      );
    });
  }, [entries, ledgerQuery, ledgerTypeFilter]);

  const darfResult = useMemo(
    () =>
      calculateMonthlyDarf({
        competenceMonth: darfMonth.trim() || currentMonthKey(),
        trades,
        previousLossCarryforward: {
          swing: Number.parseFloat(lossSwing.replace(",", ".")) || 0,
          day_trade: Number.parseFloat(lossDay.replace(",", ".")) || 0,
          fii: Number.parseFloat(lossFii.replace(",", ".")) || 0,
        },
      }),
    [darfMonth, trades, lossSwing, lossDay, lossFii]
  );

  const handleSaveAccount = () => {
    if (!canEditFinancials || !accName.trim()) return;
    const balance = Number.parseFloat(accBalance.replace(",", ".")) || 0;
    const limit = Number.parseFloat(accLimit.replace(",", ".")) || 0;
    const closing = Math.max(1, Math.min(31, Number.parseInt(accClosingDay, 10) || 25));
    const due = Math.max(1, Math.min(31, Number.parseInt(accDueDay, 10) || 5));

    upsertAccount({
      id: `acc-${Date.now()}`,
      name: accName.trim(),
      institution: accInst.trim() || (accType === "credit_card" ? "Card" : "Bank"),
      account_type: accType,
      balance_brl: balance,
      credit_limit_brl: accType === "credit_card" ? limit : 0,
      closing_day: accType === "credit_card" ? closing : null,
      due_day: accType === "credit_card" ? due : null,
      is_liquid_reserve: accType === "emergency_reserve",
      has_revolving_debt: accType === "credit_card" && balance > limit && limit > 0,
      color_hex:
        accType === "credit_card"
          ? "#F59E0B"
          : accType === "emergency_reserve"
            ? "#10B981"
            : "#06B6D4",
      icon_name: accType === "credit_card" ? "card-outline" : "wallet-outline",
      archived_at: null,
    });
    setAccName("");
    setAccInst("");
    setAccBalance("");
    setAccLimit("");
  };

  const handleSaveEnvelope = () => {
    if (!canEditFinancials || !envCat.trim()) return;
    const limit = Math.max(0, Number.parseFloat(envLimit.replace(",", ".")) || 0);
    upsertEnvelope({
      id: `env-${Date.now()}`,
      category: envCat.trim(),
      monthly_limit_brl: limit,
      is_essential: envEssential,
      color_hex: envEssential ? "#10B981" : "#06B6D4",
    });
    setEnvCat("");
    setEnvLimit("");
  };

  const handleSaveBill = () => {
    if (!canEditFinancials || !billTitle.trim()) return;
    const amt = Math.max(0, Number.parseFloat(billAmount.replace(",", ".")) || 0);
    const due = Math.max(1, Math.min(31, Number.parseInt(billDueDay, 10) || 10));
    upsertBill({
      id: `bill-${Date.now()}`,
      title: billTitle.trim(),
      category: billCat.trim() || "Geral",
      amount_brl: amt,
      entry_type: "expense",
      cadence: billCadence,
      due_day: due,
      is_essential: billEssential,
      auto_remind_days: 3,
      last_paid_month: null,
      is_active: true,
    });
    setBillTitle("");
    setBillAmount("");
  };

  const handleSaveGoal = () => {
    if (!canEditFinancials || !goalTitle.trim()) return;
    const target = Math.max(0, Number.parseFloat(goalTarget.replace(",", ".")) || 0);
    const current = Math.max(0, Number.parseFloat(goalCurrent.replace(",", ".")) || 0);
    const monthly = Math.max(0, Number.parseFloat(goalMonthly.replace(",", ".")) || 0);
    upsertGoal({
      id: `goal-${Date.now()}`,
      title: goalTitle.trim(),
      target_amount_brl: target,
      current_amount_brl: current,
      monthly_contribution_brl: monthly,
      yield_benchmark: goalBenchmark,
      color_hex: "#10B981",
      icon_name: "flag-outline",
    });
    setGoalTitle("");
    setGoalTarget("");
    setGoalCurrent("");
    setGoalMonthly("");
  };

  const segments = [
    { key: "accounts" as const, label: t("control.segAccounts") },
    { key: "budgets" as const, label: t("control.segBudgets") },
    { key: "ledger" as const, label: t("control.segLedger") },
    { key: "goals" as const, label: t("control.segGoals") },
    { key: "darf" as const, label: t("control.segDarf") },
  ];

  const headerBlock = (
    <View style={{ paddingHorizontal: 16, paddingTop: insets.top + 12, gap: 10 }}>
      <ScreenHeader
        title={t("control.title")}
        subtitle={`${entries.length} ${lang === "pt" ? "lançamentos" : "entries"} · ${accounts.length} ${lang === "pt" ? "contas" : "accounts"}`}
        rightSlot={
          <Pressable
            onPress={() => router.push("/modals/import-hub")}
            style={{
              paddingHorizontal: 10,
              height: 36,
              borderRadius: RADII.full,
              backgroundColor: c.accentSoft,
              borderWidth: 1,
              borderColor: c.accent,
              flexDirection: "row",
              alignItems: "center",
              gap: 4,
            }}
          >
            <Ionicons name="cloud-upload-outline" size={14} color={c.accentText} />
            <Text style={{ fontSize: 11, fontWeight: "700", color: c.accentText }}>OFX/CSV</Text>
          </Pressable>
        }
      />
      <SegmentedControl options={segments} value={segment} onChange={setSegment} />
    </View>
  );

  if (segment === "ledger") {
    return (
      <View style={{ flex: 1, backgroundColor: c.bgCanvas }}>
        {headerBlock}
        <View style={{ paddingHorizontal: 16, paddingVertical: 10, gap: 8 }}>
          <Input
            placeholder={lang === "pt" ? "Buscar descrição, categoria ou data..." : "Search description, category or date..."}
            value={ledgerQuery}
            onChangeText={setLedgerQuery}
          />
          <View style={{ flexDirection: "row", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <Chip
              label={lang === "pt" ? "Todos" : "All"}
              selected={ledgerTypeFilter === "all"}
              onPress={() => setLedgerTypeFilter("all")}
            />
            <Chip
              label={t("modals.expense")}
              selected={ledgerTypeFilter === "expense"}
              onPress={() => setLedgerTypeFilter("expense")}
            />
            <Chip
              label={t("modals.income")}
              selected={ledgerTypeFilter === "income"}
              onPress={() => setLedgerTypeFilter("income")}
            />
            <Badge
              label={`Q${pipelineReport.silver.data_quality_score} · ${pipelineReport.silver.anomalies.length} alerts`}
              tone={pipelineReport.silver.anomalies.length > 0 ? "amber" : "accent"}
            />
          </View>
        </View>

        <FlashList
          data={filteredEntries}
          keyExtractor={(item: CashflowEntry) => item.id}
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 120 }}
          ListEmptyComponent={
            <Card style={{ marginTop: 8, gap: 8 }}>
              <Text style={{ fontSize: 14, fontWeight: "700", color: c.textPrimary }}>
                {lang === "pt" ? "Nenhum lançamento registrado" : "No ledger entries yet"}
              </Text>
              <Text style={{ fontSize: 12, color: c.textMuted }}>
                {lang === "pt"
                  ? "Use o botão central + para lançar rápido ou importe seu extrato CSV/OFX."
                  : "Tap the center + orb to quick-log or import your bank CSV/OFX."}
              </Text>
              <Button
                title={t("pulse.importBtn")}
                variant="secondary"
                compact
                onPress={() => router.push("/modals/import-hub")}
              />
            </Card>
          }
          renderItem={({ item }: { item: CashflowEntry }) => (
            <Card style={{ marginBottom: 10, gap: 6 }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                <View style={{ flex: 1, paddingRight: 8 }}>
                  <Text style={{ fontSize: 14, fontWeight: "700", color: c.textPrimary }} numberOfLines={1}>
                    {item.description}
                  </Text>
                  <Text style={{ fontSize: 11, color: c.textMuted }}>
                    {item.category} · {formatShortDate(item.occurred_on, lang)} · {item.source_type}
                    {item.installment_total && item.installment_total > 1
                      ? ` · ${item.installment_index}/${item.installment_total}x`
                      : ""}
                  </Text>
                </View>
                <MoneyText
                  value={item.entry_type === "expense" ? -item.amount_brl : item.amount_brl}
                  style={{
                    fontSize: 15,
                    fontWeight: "800",
                    color: item.entry_type === "expense" ? c.rose : c.accent,
                  }}
                />
              </View>
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                <View style={{ flexDirection: "row", gap: 6, alignItems: "center" }}>
                  <Badge
                    label={item.is_essential ? (lang === "pt" ? "Essencial" : "Essential") : (lang === "pt" ? "Variável" : "Lifestyle")}
                    tone={item.is_essential ? "cyan" : "neutral"}
                  />
                  {item.receipt_thumbnail_uri ? (
                    <Image
                      source={{ uri: item.receipt_thumbnail_uri }}
                      style={{ width: 28, height: 28, borderRadius: 6, borderWidth: 1, borderColor: c.borderSubtle }}
                    />
                  ) : null}
                </View>
                {canEditFinancials && (
                  <Pressable onPress={() => removeCashflowEntry(item.id)} hitSlop={8}>
                    <Ionicons name="trash-outline" size={16} color={c.textMuted} />
                  </Pressable>
                )}
              </View>
            </Card>
          )}
        />
        <AppKeyboardToolbar />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: c.bgCanvas }}>
      <KeyboardAwareScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingBottom: 120, gap: 14 }}
        bottomOffset={36}
      >
        {headerBlock}

        <View style={{ paddingHorizontal: 16, gap: 14 }}>
          {segment === "accounts" && (
            <>
              {/* Credit Card Cycles Telemetry */}
              {cardCycles.length > 0 && (
                <Card style={{ gap: 10 }}>
                  <Text style={{ fontSize: 14, fontWeight: "800", color: c.textPrimary }}>
                    {lang === "pt" ? "Ciclos de Fatura & Melhor Dia" : "Credit Card Cycles & Best Buy Day"}
                  </Text>
                  {cardCycles.map((cycle) => (
                    <View
                      key={cycle.account_id}
                      style={{
                        backgroundColor: c.bgElevated,
                        borderRadius: RADII.md,
                        borderWidth: 1,
                        borderColor: c.borderSubtle,
                        padding: 12,
                        gap: 6,
                      }}
                    >
                      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                        <Text style={{ fontSize: 13, fontWeight: "800", color: c.textPrimary }}>
                          {cycle.account_name} · {cycle.institution}
                        </Text>
                        <Badge
                          label={`${t("control.bestBuyDay")}: ${cycle.best_purchase_day}`}
                          tone={cycle.utilization_pct > 70 ? "rose" : "accent"}
                        />
                      </View>
                      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                        <Text style={{ fontSize: 11, color: c.textMuted }}>
                          {t("control.closesIn")} {cycle.days_until_close}d · {t("control.dueIn")} {cycle.days_until_due}d
                        </Text>
                        <Text style={{ fontSize: 11, color: c.textSecondary, fontWeight: "700", fontVariant: ["tabular-nums"] }}>
                          {formatPct(cycle.utilization_pct, 0)} {lang === "pt" ? "uso" : "used"}
                        </Text>
                      </View>
                      <View style={{ height: 6, borderRadius: 3, backgroundColor: c.orbTrack, overflow: "hidden" }}>
                        <View
                          style={{
                            width: `${Math.min(100, Math.max(3, cycle.utilization_pct))}%`,
                            height: "100%",
                            backgroundColor: cycle.utilization_pct > 75 ? c.rose : cycle.utilization_pct > 45 ? c.amber : c.accent,
                          }}
                        />
                      </View>
                      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                        <MoneyText value={cycle.used_brl} style={{ fontSize: 12, fontWeight: "700", color: c.amber }} />
                        <MoneyText value={cycle.available_brl} style={{ fontSize: 12, fontWeight: "700", color: c.accent }} />
                      </View>
                    </View>
                  ))}
                </Card>
              )}

              {/* Registered Accounts List */}
              <Card style={{ gap: 10 }}>
                <Text style={{ fontSize: 14, fontWeight: "800", color: c.textPrimary }}>
                  {lang === "pt" ? "Carteiras & Contas" : "Wallets & Accounts"}
                </Text>
                {accounts.length === 0 ? (
                  <Text style={{ fontSize: 12, color: c.textMuted }}>
                    {lang === "pt"
                      ? "Adicione sua conta corrente, reserva de emergência ou cartão de crédito abaixo."
                      : "Add your checking wallet, emergency reserve, or credit card below."}
                  </Text>
                ) : (
                  accounts.map((acc) => (
                    <View
                      key={acc.id}
                      style={{
                        flexDirection: "row",
                        justifyContent: "space-between",
                        alignItems: "center",
                        paddingVertical: 8,
                        borderBottomWidth: 1,
                        borderBottomColor: c.borderSubtle,
                      }}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: 13, fontWeight: "700", color: c.textPrimary }}>
                          {acc.name} ({acc.institution})
                        </Text>
                        <Text style={{ fontSize: 11, color: c.textMuted }}>{acc.account_type}</Text>
                      </View>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                        <MoneyText value={acc.balance_brl} style={{ fontSize: 13, fontWeight: "800" }} />
                        {canEditFinancials && (
                          <Pressable onPress={() => deleteAccount(acc.id)} hitSlop={8}>
                            <Ionicons name="trash-outline" size={16} color={c.textMuted} />
                          </Pressable>
                        )}
                      </View>
                    </View>
                  ))
                )}
              </Card>

              {/* New Account / Card Form */}
              <Card style={{ gap: 10 }}>
                <Text style={{ fontSize: 14, fontWeight: "800", color: c.textPrimary }}>
                  {t("control.addAccount")}
                </Text>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                  {(
                    [
                      ["checking", lang === "pt" ? "Conta Corrente" : "Checking"],
                      ["emergency_reserve", lang === "pt" ? "Reserva CDI" : "Reserve"],
                      ["credit_card", lang === "pt" ? "Cartão Crédito" : "Credit Card"],
                      ["brokerage", lang === "pt" ? "Corretora" : "Brokerage"],
                    ] as const
                  ).map(([type, label]) => (
                    <Chip
                      key={type}
                      label={label}
                      selected={accType === type}
                      onPress={() => setAccType(type)}
                    />
                  ))}
                </View>
                <Input label={lang === "pt" ? "Nome da conta/cartão" : "Account / Card name"} value={accName} onChangeText={setAccName} placeholder="Ex: Nubank Principal" />
                <Input label={lang === "pt" ? "Instituição" : "Institution"} value={accInst} onChangeText={setAccInst} placeholder="Ex: Nubank, Itaú, BTG" />
                <Input
                  label={accType === "credit_card" ? (lang === "pt" ? "Fatura atual (R$)" : "Current bill used (R$)") : (lang === "pt" ? "Saldo (R$)" : "Balance (R$)")}
                  value={accBalance}
                  onChangeText={setAccBalance}
                  keyboardType="decimal-pad"
                  placeholder="0.00"
                />
                {accType === "credit_card" && (
                  <>
                    <Input label={lang === "pt" ? "Limite total (R$)" : "Credit limit (R$)"} value={accLimit} onChangeText={setAccLimit} keyboardType="decimal-pad" placeholder="5000" />
                    <View style={{ flexDirection: "row", gap: 10 }}>
                      <View style={{ flex: 1 }}>
                        <Input label={lang === "pt" ? "Dia fechamento" : "Closing day"} value={accClosingDay} onChangeText={setAccClosingDay} keyboardType="number-pad" />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Input label={lang === "pt" ? "Dia vencimento" : "Due day"} value={accDueDay} onChangeText={setAccDueDay} keyboardType="number-pad" />
                      </View>
                    </View>
                  </>
                )}
                <Button title={t("common.save")} onPress={handleSaveAccount} disabled={!canEditFinancials || !accName.trim()} />
              </Card>

              {/* Manual Reserve / Liquidity Overrides (when accounts empty or direct adjust) */}
              <Card style={{ gap: 10 }}>
                <Text style={{ fontSize: 13, fontWeight: "700", color: c.textSecondary }}>
                  {lang === "pt" ? "Ajuste Direto de Liquidez (Fallback)" : "Direct Liquidity Adjustment (Fallback)"}
                </Text>
                <View style={{ flexDirection: "row", gap: 10 }}>
                  <View style={{ flex: 1 }}>
                    <Input label={t("pulse.reserve")} value={manualReserve} onChangeText={setManualReserve} keyboardType="decimal-pad" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Input label={t("pulse.freeCash")} value={manualCheckCash} onChangeText={setManualCheckCash} keyboardType="decimal-pad" />
                  </View>
                </View>
                <Button
                  title={lang === "pt" ? "Atualizar Parâmetros" : "Update Baseline"}
                  variant="secondary"
                  compact
                  onPress={() =>
                    updateWorkspaceSettings({
                      liquidReserveManualBrl: Number.parseFloat(manualReserve.replace(",", ".")) || 0,
                      availableCheckingManualBrl: Number.parseFloat(manualCheckCash.replace(",", ".")) || 0,
                    })
                  }
                />
              </Card>
            </>
          )}

          {segment === "budgets" && (
            <>
              <Card style={{ gap: 10 }}>
                <Text style={{ fontSize: 14, fontWeight: "800", color: c.textPrimary }}>
                  {t("pulse.envelopesTitle")}
                </Text>
                {envelopeEvals.length === 0 ? (
                  <Text style={{ fontSize: 12, color: c.textMuted }}>
                    {lang === "pt"
                      ? "Crie envelopes por categoria (ex: Mercado, Lazer, Transporte) para controlar o ritmo do mês."
                      : "Create category envelopes to track your monthly burn rate."}
                  </Text>
                ) : (
                  <EnvelopeBurnRings evaluations={envelopeEvals} />
                )}
                {envelopes.map((env) => (
                  <View
                    key={env.id}
                    style={{
                      flexDirection: "row",
                      justifyContent: "space-between",
                      alignItems: "center",
                      paddingTop: 6,
                    }}
                  >
                    <Text style={{ fontSize: 12, color: c.textSecondary }}>
                      {env.category} ({env.is_essential ? "Essencial" : "Variável"})
                    </Text>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                      <MoneyText value={env.monthly_limit_brl} style={{ fontSize: 12, fontWeight: "700" }} />
                      {canEditFinancials && (
                        <Pressable onPress={() => deleteEnvelope(env.id)}>
                          <Ionicons name="trash-outline" size={14} color={c.textMuted} />
                        </Pressable>
                      )}
                    </View>
                  </View>
                ))}
              </Card>

              <Card style={{ gap: 10 }}>
                <Text style={{ fontSize: 14, fontWeight: "800", color: c.textPrimary }}>
                  {t("control.addEnvelope")}
                </Text>
                <Input label={lang === "pt" ? "Categoria" : "Category"} value={envCat} onChangeText={setEnvCat} placeholder="Ex: Alimentação, Lazer, Transporte" />
                <Input label={lang === "pt" ? "Teto mensal (R$)" : "Monthly limit (R$)"} value={envLimit} onChangeText={setEnvLimit} keyboardType="decimal-pad" placeholder="1200" />
                <View style={{ flexDirection: "row", gap: 8 }}>
                  <Chip label={lang === "pt" ? "Essencial" : "Essential"} selected={envEssential} onPress={() => setEnvEssential(true)} />
                  <Chip label={lang === "pt" ? "Estilo de vida" : "Lifestyle"} selected={!envEssential} onPress={() => setEnvEssential(false)} />
                </View>
                <Button title={t("common.save")} onPress={handleSaveEnvelope} disabled={!canEditFinancials || !envCat.trim()} />
              </Card>

              <Card style={{ gap: 10 }}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                  <Text style={{ fontSize: 14, fontWeight: "800", color: c.textPrimary }}>
                    {lang === "pt" ? "Contas & Assinaturas Recorrentes" : "Recurring Bills & Subscriptions"}
                  </Text>
                  <MoneyText value={recurringBurn.monthlyExpenseBurnBrl} style={{ fontSize: 13, fontWeight: "800", color: c.amber }} />
                </View>

                {upcomingBills.map((item) => (
                  <View
                    key={item.bill.id}
                    style={{
                      flexDirection: "row",
                      justifyContent: "space-between",
                      alignItems: "center",
                      paddingVertical: 8,
                      borderBottomWidth: 1,
                      borderBottomColor: c.borderSubtle,
                    }}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 13, fontWeight: "700", color: c.textPrimary }}>
                        {item.bill.title}
                      </Text>
                      <Text style={{ fontSize: 11, color: item.is_overdue ? c.rose : c.textMuted }}>
                        {lang === "pt" ? `Dia ${item.bill.due_day}` : `Day ${item.bill.due_day}`} · {item.bill.category}
                      </Text>
                    </View>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                      <MoneyText value={item.bill.amount_brl} style={{ fontSize: 13, fontWeight: "700" }} />
                      {!item.is_paid_this_month ? (
                        <Button title={t("pulse.markPaid")} variant="secondary" compact onPress={() => markBillPaid(item.bill.id)} />
                      ) : (
                        <Badge label="PAID" tone="accent" />
                      )}
                      {canEditFinancials && (
                        <Pressable onPress={() => deleteBill(item.bill.id)}>
                          <Ionicons name="trash-outline" size={14} color={c.textMuted} />
                        </Pressable>
                      )}
                    </View>
                  </View>
                ))}

                {recurringCandidates.length > 0 && (
                  <View style={{ gap: 6, marginTop: 6 }}>
                    <Text style={{ fontSize: 12, fontWeight: "800", color: c.cyan }}>
                      {t("control.recurringDetected")}
                    </Text>
                    {recurringCandidates.slice(0, 4).map((cand) => (
                      <View
                        key={cand.description}
                        style={{
                          flexDirection: "row",
                          justifyContent: "space-between",
                          alignItems: "center",
                          backgroundColor: c.cyanSoft,
                          padding: 8,
                          borderRadius: RADII.sm,
                        }}
                      >
                        <Text style={{ fontSize: 12, color: c.textPrimary, flex: 1 }}>
                          {cand.description} ({cand.occurrences}x)
                        </Text>
                        <Button
                          title={t("control.promoteBill")}
                          variant="secondary"
                          compact
                          onPress={() =>
                            upsertBill({
                              id: `bill-${Date.now()}`,
                              title: cand.description,
                              category: cand.category,
                              amount_brl: cand.average_amount_brl,
                              entry_type: "expense",
                              cadence: "monthly",
                              due_day: cand.suggested_due_day,
                              is_essential: cand.is_essential,
                              auto_remind_days: 3,
                              last_paid_month: null,
                              is_active: true,
                            })
                          }
                        />
                      </View>
                    ))}
                  </View>
                )}
              </Card>

              <Card style={{ gap: 10 }}>
                <Text style={{ fontSize: 14, fontWeight: "800", color: c.textPrimary }}>
                  {t("control.addBill")}
                </Text>
                <Input label={lang === "pt" ? "Descrição da conta" : "Bill title"} value={billTitle} onChangeText={setBillTitle} placeholder="Ex: Aluguel, Internet, Academia" />
                <View style={{ flexDirection: "row", gap: 10 }}>
                  <View style={{ flex: 1 }}>
                    <Input label={lang === "pt" ? "Valor (R$)" : "Amount (R$)"} value={billAmount} onChangeText={setBillAmount} keyboardType="decimal-pad" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Input label={lang === "pt" ? "Dia vencimento" : "Due day"} value={billDueDay} onChangeText={setBillDueDay} keyboardType="number-pad" />
                  </View>
                </View>
                <Input label={lang === "pt" ? "Categoria" : "Category"} value={billCat} onChangeText={setBillCat} />
                <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap" }}>
                  {(["monthly", "weekly", "yearly"] as const).map((cad) => (
                    <Chip key={cad} label={cad} selected={billCadence === cad} onPress={() => setBillCadence(cad)} />
                  ))}
                  <Chip label={lang === "pt" ? "Essencial" : "Essential"} selected={billEssential} onPress={() => setBillEssential((v) => !v)} />
                </View>
                <Button title={t("common.save")} onPress={handleSaveBill} disabled={!canEditFinancials || !billTitle.trim()} />
              </Card>
            </>
          )}

          {segment === "goals" && (
            <>
              <Card style={{ gap: 10 }}>
                <Text style={{ fontSize: 14, fontWeight: "800", color: c.textPrimary }}>
                  {lang === "pt" ? "Metas & Reservas Indexadas (CDI/SELIC/IPCA+)" : "Savings Goals & CDI/IPCA Projections"}
                </Text>
                {goalProjections.length === 0 ? (
                  <Text style={{ fontSize: 12, color: c.textMuted }}>
                    {lang === "pt"
                      ? "Nenhuma meta cadastrada ainda. Crie sua meta de reserva ou objetivo abaixo."
                      : "No goals created yet. Add your reserve or savings target below."}
                  </Text>
                ) : (
                  goalProjections.map((gp) => (
                    <View
                      key={gp.goal.id}
                      style={{
                        backgroundColor: c.bgElevated,
                        borderRadius: RADII.md,
                        borderWidth: 1,
                        borderColor: c.borderSubtle,
                        padding: 12,
                        gap: 6,
                      }}
                    >
                      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                        <Text style={{ fontSize: 13, fontWeight: "800", color: c.textPrimary }}>
                          {gp.goal.title}
                        </Text>
                        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                          <Badge label={gp.goal.yield_benchmark.toUpperCase()} tone="accent" />
                          {canEditFinancials && (
                            <Pressable onPress={() => deleteGoal(gp.goal.id)}>
                              <Ionicons name="trash-outline" size={14} color={c.textMuted} />
                            </Pressable>
                          )}
                        </View>
                      </View>
                      <View style={{ height: 6, borderRadius: 3, backgroundColor: c.orbTrack, overflow: "hidden" }}>
                        <View
                          style={{
                            width: `${Math.min(100, Math.max(2, gp.progress_pct))}%`,
                            height: "100%",
                            backgroundColor: c.accent,
                          }}
                        />
                      </View>
                      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                        <MoneyText value={gp.goal.current_amount_brl} style={{ fontSize: 12, fontWeight: "700" }} />
                        <MoneyText value={gp.goal.target_amount_brl} style={{ fontSize: 12, color: c.textMuted }} />
                      </View>
                      <Text style={{ fontSize: 11, color: c.textMuted }}>
                        {formatPct(gp.progress_pct, 1)} · {gp.estimated_months_to_target !== null ? `${gp.estimated_months_to_target}m` : "—"} · +R$ {gp.estimated_monthly_yield_brl.toFixed(2)}/m ({gp.effective_annual_rate_pct}% a.a.)
                      </Text>
                    </View>
                  ))
                )}
              </Card>

              <Card style={{ gap: 10 }}>
                <Text style={{ fontSize: 14, fontWeight: "800", color: c.textPrimary }}>
                  {t("control.addGoal")}
                </Text>
                <Input label={lang === "pt" ? "Nome da meta" : "Goal name"} value={goalTitle} onChangeText={setGoalTitle} placeholder="Ex: Reserva 6 Meses, Viagem, Troca Carro" />
                <View style={{ flexDirection: "row", gap: 10 }}>
                  <View style={{ flex: 1 }}>
                    <Input label={lang === "pt" ? "Meta (R$)" : "Target (R$)"} value={goalTarget} onChangeText={setGoalTarget} keyboardType="decimal-pad" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Input label={lang === "pt" ? "Guardado (R$)" : "Saved (R$)"} value={goalCurrent} onChangeText={setGoalCurrent} keyboardType="decimal-pad" />
                  </View>
                </View>
                <Input label={lang === "pt" ? "Aporte mensal (R$)" : "Monthly deposit (R$)"} value={goalMonthly} onChangeText={setGoalMonthly} keyboardType="decimal-pad" />
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                  {(["cdi", "selic", "ipca_plus", "none"] as const).map((bm) => (
                    <Chip key={bm} label={bm.toUpperCase()} selected={goalBenchmark === bm} onPress={() => setGoalBenchmark(bm)} />
                  ))}
                </View>
                <Button title={t("common.save")} onPress={handleSaveGoal} disabled={!canEditFinancials || !goalTitle.trim()} />
              </Card>
            </>
          )}

          {segment === "darf" && (
            <>
              <Card style={{ gap: 10 }}>
                <Text style={{ fontSize: 14, fontWeight: "800", color: c.textPrimary }}>
                  {t("control.darfTitle")}
                </Text>
                <Input
                  label={lang === "pt" ? "Mês de competência (AAAA-MM)" : "Competence Month (YYYY-MM)"}
                  value={darfMonth}
                  onChangeText={setDarfMonth}
                  placeholder="2026-12"
                />
                <View style={{ flexDirection: "row", gap: 8 }}>
                  <View style={{ flex: 1 }}>
                    <Input label="Prej. Swing" value={lossSwing} onChangeText={setLossSwing} keyboardType="decimal-pad" placeholder="0" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Input label="Prej. DT" value={lossDay} onChangeText={setLossDay} keyboardType="decimal-pad" placeholder="0" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Input label="Prej. FII" value={lossFii} onChangeText={setLossFii} keyboardType="decimal-pad" placeholder="0" />
                  </View>
                </View>

                <View
                  style={{
                    backgroundColor: c.bgElevated,
                    borderRadius: RADII.md,
                    borderWidth: 1,
                    borderColor: c.borderSubtle,
                    padding: 12,
                    gap: 8,
                  }}
                >
                  <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                    <Badge
                      label={darfResult.swing_stock_exempt_20k ? t("control.darfExempt") : t("control.darfTaxable")}
                      tone={darfResult.swing_stock_exempt_20k ? "accent" : "amber"}
                    />
                    <Text style={{ fontSize: 11, fontWeight: "700", color: c.textMuted }}>
                      DARF {darfResult.darf_code}
                    </Text>
                  </View>
                  <Text style={{ fontSize: 11, color: c.textMuted }}>
                    {lang === "pt" ? "DARF líquido a recolher" : "Total DARF 6015 due"}
                  </Text>
                  <MoneyText
                    value={darfResult.total_darf_due_brl}
                    style={{
                      fontSize: 24,
                      fontWeight: "800",
                      color: darfResult.total_darf_due_brl > 0 ? c.amber : c.accent,
                    }}
                  />
                  <Text style={{ fontSize: 11, color: c.textSecondary }}>
                    Swing: R$ {darfResult.swing_stock_pnl_brl.toFixed(2)} · DT: R$ {darfResult.day_trade_pnl_brl.toFixed(2)} · FII: R$ {darfResult.fii_pnl_brl.toFixed(2)} · IRRF: R$ {darfResult.irrf_withheld_brl.toFixed(2)}
                  </Text>
                  {darfResult.notes.map((n, idx) => (
                    <Text key={idx} style={{ fontSize: 11, color: c.textMuted }}>
                      • {n}
                    </Text>
                  ))}
                </View>

                <Button
                  title={lang === "pt" ? "Importar Notas/CSV B3" : "Import B3 Trades"}
                  variant="secondary"
                  onPress={() => router.push("/modals/import-hub")}
                />
              </Card>
            </>
          )}
        </View>
      </KeyboardAwareScrollView>
      <AppKeyboardToolbar />
    </View>
  );
}
