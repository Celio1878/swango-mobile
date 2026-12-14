import { Ionicons } from "@expo/vector-icons";
import * as Clipboard from "expo-clipboard";
import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system/legacy";
import { router } from "expo-router";
import * as Sharing from "expo-sharing";
import React, { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, Linking, Pressable, Share, Switch, Text, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import QRCode from "react-native-qrcode-svg";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "../src/auth/AuthProvider";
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
} from "../src/components/ui";
import { useAi } from "../src/context/AiContext";
import { useVault } from "../src/context/VaultContext";
import {
  ACADEMY_TRACKS,
  B3_ASSET_CLASS_GUIDE,
  computeCompoundInvestmentProjection,
  computeOverallAcademyProgress,
  computeSalaryAllocationPlan,
  computeSecurityAuditScore,
  evaluateDarfLearningScenario,
  SECURITY_AUDIT_CHECKLIST,
} from "../src/engines/academy";
import { computeDecisionAlpha } from "../src/engines/decisionAlpha";
import { SWANGO_LEGAL_URLS } from "../src/lib/uiLayout";
import { useTheme } from "../src/theme/ThemeContext";
import { RADII } from "../src/theme/tokens";

type HubSection = "workspaces" | "academy" | "settings";

export default function HubScreen() {
  const { t, i18n } = useTranslation();
  const { theme, preference, setPreference } = useTheme();
  const c = theme.colors;
  const insets = useSafeAreaInsets();
  const lang: "en" | "pt" = i18n.language?.startsWith("pt") ? "pt" : "en";

  const {
    biometricEnabled,
    isPrivacyVeiled,
    notificationsEnabled,
    togglePrivacyVeil,
    setBiometricEnabled,
    setNotificationsEnabled,
  } = useAuth();
  const { activeProviderLabel, installedModels } = useAi();

  const {
    meta,
    proposals,
    decisions,
    marketCatalog,
    cloudWorkspaces,
    cloudSyncStatus,
    academyProgress,
    switchCloudWorkspace,
    createCloudWorkspace,
    inviteCloudMember,
    voteOnProposal,
    createSharedSnapshot,
    buildSwanGoExport,
    importSwanGoPackage,
    syncNow,
    toggleAcademyLesson,
    toggleSecurityChecklistItem,
    answerAcademyQuiz,
    clearWorkspaceData,
  } = useVault();

  const [section, setSection] = useState<HubSection>("workspaces");
  const [newWsName, setNewWsName] = useState("");
  const [inviteEmail, setInviteEmail] = useState("");
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [creatingShare, setCreatingShare] = useState(false);

  // Interactive Academy calculator state
  const [calcSalary, setCalcSalary] = useState("6000");
  const [calcFixed, setCalcFixed] = useState("3000");
  const [calcMonthlyInvest, setCalcMonthlyInvest] = useState("1000");
  const [calcYears, setCalcYears] = useState("10");

  const currentPrices = useMemo(() => {
    const out: Record<string, number> = {};
    for (const a of marketCatalog) out[a.ticker] = a.close_price_brl;
    return out;
  }, [marketCatalog]);

  const alphaSummary = useMemo(
    () => computeDecisionAlpha({ decisions, proposals, currentPrices }),
    [decisions, proposals, currentPrices]
  );

  const academyStats = useMemo(
    () => computeOverallAcademyProgress(academyProgress),
    [academyProgress]
  );

  const securityAudit = useMemo(
    () => computeSecurityAuditScore(academyProgress.checkedSecurityIds),
    [academyProgress.checkedSecurityIds]
  );

  const salarySim = useMemo(
    () =>
      computeSalaryAllocationPlan({
        netSalaryBrl: Number.parseFloat(calcSalary.replace(",", ".")) || 0,
        fixedBillsBrl: Number.parseFloat(calcFixed.replace(",", ".")) || 0,
        variableLifestyleBrl: 0,
        rulePreset: "50-30-20",
      }),
    [calcSalary, calcFixed]
  );

  const compoundSim = useMemo(
    () =>
      computeCompoundInvestmentProjection({
        initialAmountBrl: 0,
        monthlyContributionBrl: Number.parseFloat(calcMonthlyInvest.replace(",", ".")) || 0,
        years: Number.parseInt(calcYears, 10) || 10,
        nominalAnnualReturnPct: 12,
        inflationAnnualPct: 4.5,
      }),
    [calcMonthlyInvest, calcYears]
  );

  const darfSim = useMemo(
    () =>
      evaluateDarfLearningScenario({
        assetClass: "STOCK",
        tradeMode: "swing",
        monthlyGrossSalesBrl: 18500,
        grossProfitBrl: 2400,
        accumulatedPriorLossBrl: 0,
      }),
    []
  );

  const handleCreateShareLink = async () => {
    setCreatingShare(true);
    try {
      const res = await createSharedSnapshot({
        structureType: "executive_summary",
        privacyMode: isPrivacyVeiled ? "percentage_masked" : "full_brl",
        ttlHours: 72,
      });
      setShareUrl(res.url);
      await Share.share({ message: `SwanGo Dossier: ${res.url}`, url: res.url });
    } finally {
      setCreatingShare(false);
    }
  };

  const handleExportSwanGoJson = async () => {
    const pkg = buildSwanGoExport(isPrivacyVeiled ? "percentage_masked" : "full_brl");
    const json = JSON.stringify(pkg, null, 2);
    const uri = `${FileSystem.cacheDirectory ?? ""}backup-${Date.now()}.swango.json`;
    await FileSystem.writeAsStringAsync(uri, json, { encoding: FileSystem.EncodingType.UTF8 });
    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(uri, { mimeType: "application/json" });
    } else {
      await Clipboard.setStringAsync(json);
      Alert.alert("SwanGo", lang === "pt" ? "Cópia de segurança pronta!" : "Backup file copied!");
    }
  };

  const handleRestoreSwanGoJson = async () => {
    const picked = await DocumentPicker.getDocumentAsync({ type: ["application/json", "*/*"], copyToCacheDirectory: true });
    if (picked.canceled || !picked.assets?.[0]) return;
    const raw = await FileSystem.readAsStringAsync(picked.assets[0].uri);
    try {
      const parsed = JSON.parse(raw);
      const result = importSwanGoPackage(parsed);
      Alert.alert(result.ok ? "SwanGo" : "Error", result.message);
    } catch {
      Alert.alert("Error", "Invalid .swango.json");
    }
  };

  const openLegal = (url: string) => {
    void Linking.openURL(url);
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.bgCanvas }}>
      <KeyboardAwareScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{
          paddingTop: insets.top + 12,
          paddingHorizontal: 16,
          paddingBottom: 120,
          gap: 14,
        }}
        bottomOffset={36}
      >
        <ScreenHeader
          title={t("hub.title")}
          subtitle={`${meta.name} · ${activeProviderLabel}`}
          hideGlobalShortcuts
          rightSlot={
            <View style={{ flexDirection: "row", gap: 6 }}>
              <Pressable
                onPress={() => router.push("/modals/qr-scanner")}
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: RADII.full,
                  backgroundColor: c.accentSoft,
                  borderWidth: 1,
                  borderColor: c.accent,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Ionicons name="qr-code-outline" size={17} color={c.accentText} />
              </Pressable>
              <Pressable
                onPress={() => router.back()}
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: RADII.full,
                  backgroundColor: c.bgSurface,
                  borderWidth: 1,
                  borderColor: c.borderSubtle,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Ionicons name="close" size={18} color={c.textSecondary} />
              </Pressable>
            </View>
          }
        />

        <SegmentedControl
          value={section}
          onChange={setSection}
          options={[
            { key: "workspaces", label: t("hub.workspacesTitle").split(" ")[0] },
            { key: "academy", label: "Academy" },
            { key: "settings", label: lang === "pt" ? "Ajustes" : "Settings" },
          ]}
        />

        {/* Persistent Local AI Runtime Card */}
        <Card variant="accent" style={{ gap: 8 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <Text style={{ fontSize: 14, fontWeight: "800", color: c.textPrimary }}>
              {t("ai.modelsTitle")}
            </Text>
            <Badge label={activeProviderLabel} tone="cyan" />
          </View>
          <Text style={{ fontSize: 12, color: c.textSecondary }}>
            {installedModels.length} {lang === "pt" ? "modelos prontos" : "models ready"} · 100% offline · $0.00/mo
          </Text>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Button title={t("ai.modelsTitle")} compact style={{ flex: 1 }} onPress={() => router.push("/modals/ai-models")} />
            <Button title={t("ai.askCopilot")} variant="secondary" compact style={{ flex: 1 }} onPress={() => router.push("/modals/ai-copilot")} />
          </View>
        </Card>

        {section === "workspaces" && (
          <>
            {/* Share Link + QR + .swango.json */}
            <Card style={{ gap: 10 }}>
              <Text style={{ fontSize: 14, fontWeight: "800", color: c.textPrimary }}>
                {t("hub.shareTitle")}
              </Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                <Button
                  title={lang === "pt" ? "Criar Link Privado" : "Create Private Link"}
                  loading={creatingShare}
                  onPress={handleCreateShareLink}
                  compact
                />
                <Button
                  title={t("hub.scanQr")}
                  variant="secondary"
                  onPress={() => router.push("/modals/qr-scanner")}
                  compact
                />
                <Button
                  title=".swango.json"
                  variant="outline"
                  onPress={handleExportSwanGoJson}
                  compact
                />
                <Button
                  title={lang === "pt" ? "Restaurar" : "Restore"}
                  variant="outline"
                  onPress={handleRestoreSwanGoJson}
                  compact
                />
              </View>
              {shareUrl && (
                <View style={{ alignItems: "center", gap: 8, paddingTop: 6 }}>
                  <View style={{ padding: 10, backgroundColor: "#FFFFFF", borderRadius: 12 }}>
                    <QRCode value={shareUrl} size={130} />
                  </View>
                  <Text style={{ fontSize: 11, color: c.textMuted }} numberOfLines={1}>
                    {shareUrl}
                  </Text>
                </View>
              )}
            </Card>

            {/* Cloud Workspaces & Collaboration */}
            <Card style={{ gap: 10 }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                <Text style={{ fontSize: 14, fontWeight: "800", color: c.textPrimary }}>
                  {t("hub.workspacesTitle")}
                </Text>
                <Button title="Sync" variant="secondary" compact onPress={() => void syncNow()} />
              </View>
              {cloudWorkspaces.length > 0 && (
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                  {cloudWorkspaces.map((ws) => (
                    <Chip
                      key={ws.id}
                      label={`${ws.name} (${ws.role})`}
                      selected={meta.cloudWorkspaceId === ws.id}
                      onPress={() => void switchCloudWorkspace(ws.id)}
                    />
                  ))}
                </View>
              )}
              <View style={{ flexDirection: "row", gap: 8, alignItems: "flex-end" }}>
                <View style={{ flex: 1 }}>
                  <Input label={lang === "pt" ? "Novo workspace compartilhado" : "New shared workspace"} value={newWsName} onChangeText={setNewWsName} placeholder="Ex: Casa & Investimentos" />
                </View>
                <Button
                  title="+"
                  compact
                  disabled={!newWsName.trim()}
                  onPress={async () => {
                    const res = await createCloudWorkspace(newWsName);
                    if (res.ok) setNewWsName("");
                    else Alert.alert("SwanGo", res.error || "Sign in required");
                  }}
                />
              </View>
              <View style={{ flexDirection: "row", gap: 8, alignItems: "flex-end" }}>
                <View style={{ flex: 1 }}>
                  <Input label={lang === "pt" ? "Convidar revisor/membro" : "Invite member email"} value={inviteEmail} onChangeText={setInviteEmail} keyboardType="email-address" autoCapitalize="none" placeholder="partner@email.com" />
                </View>
                <Button
                  title="Invite"
                  variant="secondary"
                  compact
                  disabled={!inviteEmail.trim()}
                  onPress={async () => {
                    const res = await inviteCloudMember(inviteEmail, "reviewer");
                    if (res.ok) {
                      setInviteEmail("");
                      Alert.alert("SwanGo", lang === "pt" ? "Convite enviado!" : "Member invited!");
                    } else {
                      Alert.alert("SwanGo", res.error || "Failed");
                    }
                  }}
                />
              </View>
            </Card>

            {/* Trade Proposals & Decision Alpha */}
            <Card style={{ gap: 10 }}>
              <Text style={{ fontSize: 14, fontWeight: "800", color: c.textPrimary }}>
                {lang === "pt" ? "Propostas & Decision Alpha" : "Trade Proposals & Decision Alpha"}
              </Text>
              <Text style={{ fontSize: 12, color: c.textSecondary }}>
                Hit Rate: {alphaSummary.owner_hit_rate_pct}% · Tracked: {alphaSummary.total_tracked} · Alpha: R$ {alphaSummary.cumulative_alpha_brl.toFixed(0)}
              </Text>
              {proposals.length === 0 ? (
                <Text style={{ fontSize: 12, color: c.textMuted }}>
                  {lang === "pt"
                    ? "Nenhuma proposta ativa. Crie uma a partir da tela 'Posso Comprar?'."
                    : "No open proposals yet. Create one directly from 'Can I Buy?'."}
                </Text>
              ) : (
                proposals.map((prop) => (
                  <View
                    key={prop.id}
                    style={{
                      backgroundColor: c.bgElevated,
                      padding: 10,
                      borderRadius: RADII.md,
                      gap: 6,
                    }}
                  >
                    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                      <Text style={{ fontSize: 13, fontWeight: "800", color: c.textPrimary }}>
                        {prop.title}
                      </Text>
                      <Badge label={prop.status.toUpperCase()} tone={prop.budget_traffic_light === "GREEN" ? "accent" : "amber"} />
                    </View>
                    <MoneyText value={prop.proposed_amount_brl} style={{ fontSize: 13, fontWeight: "700" }} />
                    <View style={{ flexDirection: "row", gap: 6 }}>
                      {(["APPROVE", "CAUTION", "REJECT"] as const).map((v) => (
                        <Button
                          key={v}
                          title={v}
                          variant={v === "APPROVE" ? "primary" : v === "CAUTION" ? "secondary" : "danger"}
                          compact
                          onPress={() => void voteOnProposal({ proposalId: prop.id, verdict: v, rationale: v })}
                        />
                      ))}
                    </View>
                  </View>
                ))
              )}
            </Card>
          </>
        )}

        {section === "academy" && (
          <>
            <Card style={{ gap: 8 }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                <Text style={{ fontSize: 14, fontWeight: "800", color: c.textPrimary }}>
                  {t("hub.academyTitle")}
                </Text>
                <Badge label={`${academyStats.overallMasteryPct}%`} tone="accent" />
              </View>
              <Text style={{ fontSize: 12, color: c.textMuted }}>
                {academyStats.completedLessons}/{academyStats.totalLessons} lessons · {academyStats.correctQuestions}/{academyStats.totalQuestions} quiz · Security {securityAudit.scorePct}%
              </Text>
            </Card>

            {/* Interactive Micro-Calculators */}
            <Card style={{ gap: 10 }}>
              <Text style={{ fontSize: 14, fontWeight: "800", color: c.textPrimary }}>
                {lang === "pt" ? "Simuladores Financeiros Interativos" : "Interactive Financial Simulators"}
              </Text>
              <View style={{ flexDirection: "row", gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <Input label={lang === "pt" ? "Salário Líquido" : "Net Salary"} value={calcSalary} onChangeText={setCalcSalary} keyboardType="decimal-pad" />
                </View>
                <View style={{ flex: 1 }}>
                  <Input label={lang === "pt" ? "Contas Fixas" : "Fixed Bills"} value={calcFixed} onChangeText={setCalcFixed} keyboardType="decimal-pad" />
                </View>
              </View>
              <Text style={{ fontSize: 12, color: c.accentText }}>
                50/30/20: {salarySim.payYourselfFirstTransferBrl.toFixed(0)} R$/mês reserva · Lazer seguro/dia R$ {salarySim.dailyDiscretionarySafeBrl.toFixed(2)}
              </Text>

              <View style={{ flexDirection: "row", gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <Input label={lang === "pt" ? "Aporte Mensal" : "Monthly Invest"} value={calcMonthlyInvest} onChangeText={setCalcMonthlyInvest} keyboardType="decimal-pad" />
                </View>
                <View style={{ flex: 1 }}>
                  <Input label={lang === "pt" ? "Anos" : "Years"} value={calcYears} onChangeText={setCalcYears} keyboardType="number-pad" />
                </View>
              </View>
              <Text style={{ fontSize: 12, color: c.cyan }}>
                12% a.a. ({calcYears}y): Real R$ {compoundSim.realFinalBalanceBrl.toLocaleString("pt-BR")} · Renda Passiva R$ {compoundSim.estimatedMonthlyPassiveIncomeRealBrl.toLocaleString("pt-BR")}/m
              </Text>
              <Text style={{ fontSize: 11, color: c.textMuted }}>
                DARF 20k Check: {lang === "pt" ? darfSim.ruleSummary.pt : darfSim.ruleSummary.en}
              </Text>
            </Card>

            {/* 4 Academy Tracks + Quizzes */}
            {ACADEMY_TRACKS.map((track) => (
              <Card key={track.id} style={{ gap: 10 }}>
                <Badge label={lang === "pt" ? track.badge.pt : track.badge.en} tone="cyan" />
                <Text style={{ fontSize: 14, fontWeight: "800", color: c.textPrimary }}>
                  {lang === "pt" ? track.title.pt : track.title.en}
                </Text>
                {track.lessons.map((lesson) => {
                  const done = academyProgress.completedLessonIds.includes(lesson.id);
                  return (
                    <Pressable
                      key={lesson.id}
                      onPress={() => toggleAcademyLesson(lesson.id)}
                      style={{
                        flexDirection: "row",
                        alignItems: "flex-start",
                        gap: 8,
                        paddingVertical: 6,
                        borderTopWidth: 1,
                        borderTopColor: c.borderSubtle,
                      }}
                    >
                      <Ionicons
                        name={done ? "checkmark-circle" : "ellipse-outline"}
                        size={18}
                        color={done ? c.accent : c.textMuted}
                      />
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: 13, fontWeight: "700", color: c.textPrimary }}>
                          {lang === "pt" ? lesson.title.pt : lesson.title.en} ({lesson.durationMinutes}m)
                        </Text>
                        <Text style={{ fontSize: 11, color: c.textMuted }}>
                          {lang === "pt" ? lesson.summary.pt : lesson.summary.en}
                        </Text>
                      </View>
                    </Pressable>
                  );
                })}
                {track.quiz.slice(0, 1).map((q) => (
                  <View key={q.id} style={{ backgroundColor: c.bgElevated, padding: 10, borderRadius: RADII.md, gap: 6 }}>
                    <Text style={{ fontSize: 12, fontWeight: "700", color: c.textPrimary }}>
                      Quiz: {lang === "pt" ? q.question.pt : q.question.en}
                    </Text>
                    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                      {q.options.map((opt, idx) => (
                        <Chip
                          key={idx}
                          label={lang === "pt" ? opt.pt : opt.en}
                          selected={academyProgress.quizAnswers[q.id] === idx}
                          onPress={() => answerAcademyQuiz(q.id, idx)}
                        />
                      ))}
                    </View>
                  </View>
                ))}
              </Card>
            ))}

            {/* 10-Point Anti-Scam Checklist + B3 Reference */}
            <Card style={{ gap: 8 }}>
              <Text style={{ fontSize: 14, fontWeight: "800", color: c.textPrimary }}>
                {lang === "pt" ? "Checklist Anti-Golpe (10 Pontos)" : "Anti-Scam Security Checklist"}
              </Text>
              {SECURITY_AUDIT_CHECKLIST.map((item) => {
                const checked = academyProgress.checkedSecurityIds.includes(item.id);
                return (
                  <Pressable
                    key={item.id}
                    onPress={() => toggleSecurityChecklistItem(item.id)}
                    style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 4 }}
                  >
                    <Ionicons
                      name={checked ? "shield-checkmark" : "shield-outline"}
                      size={16}
                      color={checked ? c.accent : c.textMuted}
                    />
                    <Text style={{ fontSize: 12, color: c.textSecondary, flex: 1 }}>
                      {lang === "pt" ? item.title.pt : item.title.en}
                    </Text>
                  </Pressable>
                );
              })}
            </Card>

            <Card style={{ gap: 6 }}>
              <Text style={{ fontSize: 14, fontWeight: "800", color: c.textPrimary }}>
                B3 & Global Reference
              </Text>
              {B3_ASSET_CLASS_GUIDE.map((row) => (
                <Text key={row.assetClass} style={{ fontSize: 11, color: c.textMuted }}>
                  • {row.assetClass}: {lang === "pt" ? row.taxRule.pt : row.taxRule.en}
                </Text>
              ))}
            </Card>
          </>
        )}

        {section === "settings" && (
          <>
            {/* Open-Source Local-First Status */}
            <Card style={{ gap: 10 }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                <Text style={{ fontSize: 14, fontWeight: "800", color: c.textPrimary }}>
                  {t("hub.securityTitle")}
                </Text>
                <Badge
                  label="100% Free · Apache-2.0"
                  tone="accent"
                />
              </View>
              <Text style={{ fontSize: 12, color: c.textSecondary }}>
                {lang === "pt"
                  ? "Cofre 100% local e sem nuvem (SQLite WAL + modelos GGUF no aparelho). Zero login e zero assinaturas."
                  : "100% local-first zero-cloud vault (SQLite WAL + on-device GGUF models). No accounts or subscriptions."}
              </Text>
            </Card>

            {/* Native Security Toggles */}
            <Card style={{ gap: 12 }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                <Text style={{ fontSize: 13, fontWeight: "700", color: c.textPrimary }}>{t("hub.biometricLock")}</Text>
                <Switch value={biometricEnabled} onValueChange={(v) => void setBiometricEnabled(v)} trackColor={{ true: c.accent }} />
              </View>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                <Text style={{ fontSize: 13, fontWeight: "700", color: c.textPrimary }}>{t("hub.privacyVeil")}</Text>
                <Switch value={isPrivacyVeiled} onValueChange={togglePrivacyVeil} trackColor={{ true: c.amber }} />
              </View>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                <Text style={{ fontSize: 13, fontWeight: "700", color: c.textPrimary }}>{t("hub.notifications")}</Text>
                <Switch value={notificationsEnabled} onValueChange={setNotificationsEnabled} trackColor={{ true: c.accent }} />
              </View>
            </Card>

            {/* Appearance & Language */}
            <Card style={{ gap: 10 }}>
              <Text style={{ fontSize: 13, fontWeight: "700", color: c.textPrimary }}>{t("hub.themeLabel")}</Text>
              <View style={{ flexDirection: "row", gap: 8 }}>
                {(["dark", "light", "system"] as const).map((mode) => (
                  <Chip key={mode} label={mode.toUpperCase()} selected={preference === mode} onPress={() => setPreference(mode)} />
                ))}
              </View>
              <Text style={{ fontSize: 13, fontWeight: "700", color: c.textPrimary, marginTop: 4 }}>{t("hub.langLabel")}</Text>
              <View style={{ flexDirection: "row", gap: 8 }}>
                <Chip label="Português (BR)" selected={lang === "pt"} onPress={() => void i18n.changeLanguage("pt")} />
                <Chip label="English" selected={lang === "en"} onPress={() => void i18n.changeLanguage("en")} />
              </View>
            </Card>

            {/* Legal & Apple Guideline 2.3.2 / 5.1.1 Links */}
            <Card style={{ gap: 10 }}>
              <Button title={t("hub.termsEula")} variant="outline" compact onPress={() => openLegal(SWANGO_LEGAL_URLS.termsOfUse)} />
              <Button title={t("hub.appleEula")} variant="outline" compact onPress={() => openLegal(SWANGO_LEGAL_URLS.appleStandardEula)} />
              <Button title={t("hub.privacyPolicy")} variant="outline" compact onPress={() => openLegal(SWANGO_LEGAL_URLS.privacyPolicy)} />
              <Button title={t("hub.support")} variant="outline" compact onPress={() => openLegal(SWANGO_LEGAL_URLS.support)} />
              <Button title={t("hub.deleteAccount")} variant="outline" compact onPress={() => openLegal(SWANGO_LEGAL_URLS.deleteAccount)} />
              <Button
                title={lang === "pt" ? "Limpar Todos os Dados (R$ 0,00)" : "Reset All Data (R$ 0.00)"}
                variant="danger"
                compact
                onPress={() =>
                  Alert.alert(
                    "SwanGo",
                    lang === "pt" ? "Apagar todos os dados locais do aparelho?" : "Erase all local vault data?",
                    [
                      { text: t("common.cancel"), style: "cancel" },
                      { text: t("common.delete"), style: "destructive", onPress: clearWorkspaceData },
                    ]
                  )
                }
              />
            </Card>
          </>
        )}
      </KeyboardAwareScrollView>
      <AppKeyboardToolbar />
    </View>
  );
}
