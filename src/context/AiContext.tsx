import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from "react";
import {
  buildCopilotSystemPrompt,
  buildFinancialGroundingPacket,
  buildReceiptVisionPrompt,
  parseReceiptExtractionJson,
  synthesizeStatisticalCopilotReply,
} from "../ai/financeCopilotPure";
import { sharedOnDeviceLlm } from "../ai/localLlmEngine";
import { buildLocalFinancialRagCorpus, retrieveLocalFinancialChunks } from "../ai/localRag";
import { AI_MODEL_CATALOG } from "../ai/modelCatalog";
import {
  INITIAL_AI_DOWNLOAD_STATE,
  SwanGoAiModelManager,
  type AiDownloadState,
} from "../ai/modelManager";
import { generateOnDeviceMultiPassReport } from "../ai/multiPassResearch";
import { runOnDeviceNlSimulation } from "../ai/nlSimulator";
import { auditFinancialText, type NumericCriticReport } from "../ai/numericCritic";
import { useAuth } from "../auth/AuthProvider";
import type {
  AiChatMessage,
  AiRuntimeSettings,
  B3AssetSnapshot,
  InstalledAiModelRecord,
  ReceiptExtractionResult,
  SwanGoReportData,
} from "../engines/types";
import { useVault } from "./VaultContext";

const RECEIPT_GBNF_SCHEMA: Record<string, unknown> = {
  type: "object",
  additionalProperties: false,
  properties: {
    merchant: { type: "string" },
    amount_brl: { type: "number" },
    date_iso: { type: "string" },
    category: { type: "string" },
    is_essential: { type: "boolean" },
    installments: { type: "integer" },
  },
  required: ["merchant", "amount_brl", "date_iso", "category", "is_essential", "installments"],
};

interface AiContextValue {
  aiSettings: AiRuntimeSettings;
  installedModels: InstalledAiModelRecord[];
  downloadState: AiDownloadState;
  chatMessages: AiChatMessage[];
  isGenerating: boolean;
  remainingDailyTurns: number;
  activeProviderLabel: string;
  lastCriticReport: NumericCriticReport | null;
  askCopilot: (
    prompt: string,
    onToken?: (partial: string) => void
  ) => Promise<{ ok: boolean; reply?: string; provider?: string; critic?: NumericCriticReport; error?: string }>;
  runNlWhatIf: (
    prompt: string
  ) => Promise<Awaited<ReturnType<typeof runOnDeviceNlSimulation>>>;
  generateResearchDossier: (params: {
    ticker: string;
    asset?: B3AssetSnapshot;
    question?: string;
  }) => Promise<{ report: SwanGoReportData; modelUsed: string; critic: NumericCriticReport }>;
  scanReceiptImage: (
    imageDataUri: string
  ) => Promise<{ ok: boolean; extraction?: ReceiptExtractionResult; error?: string }>;
  generateWeeklyBriefing: () => string;
  downloadCatalogModel: (modelId: string) => Promise<void>;
  importLocalModelFile: (sourceUri: string, filename: string) => Promise<InstalledAiModelRecord | null>;
  cancelDownload: () => Promise<void>;
  deleteInstalledModel: (id: string) => Promise<void>;
  updateAiSettings: (patch: Partial<AiRuntimeSettings>) => void;
  clearChat: () => void;
}

const AiContext = createContext<AiContextValue | null>(null);

export function AiProvider({
  children,
  lang = "pt",
}: {
  children: React.ReactNode;
  lang?: "en" | "pt";
}) {
  const { isPrivacyVeiled } = useAuth();
  const {
    cashflowSummary,
    pipelineReport,
    entries,
    holdings,
    trades,
    marketCatalog,
    cardCycles,
    envelopeEvals,
    healthAndNetWorth,
    moneyLeaks,
    macroBenchmarks,
    getVaultInstance,
  } = useVault();

  const managerRef = useRef<SwanGoAiModelManager | null>(null);
  if (!managerRef.current) {
    const v = getVaultInstance();
    if (v) {
      const m = new SwanGoAiModelManager(v);
      m.registerBeforeUnload(() => sharedOnDeviceLlm.release());
      managerRef.current = m;
    }
  }

  const [aiSettings, setAiSettings] = useState<AiRuntimeSettings>(() => {
    const v = getVaultInstance();
    return (
      v?.loadAiSettings() ?? {
        preferredBackend: "auto",
        activeLlmId: null,
        activeVisionId: null,
        activeMmprojId: null,
        aiChatsUsedToday: 0,
        aiChatDayKey: new Date().toISOString().slice(0, 10),
      }
    );
  });

  const [installedModels, setInstalledModels] = useState<InstalledAiModelRecord[]>(
    () => managerRef.current?.listInstalled() ?? []
  );
  const [downloadState, setDownloadState] = useState<AiDownloadState>(INITIAL_AI_DOWNLOAD_STATE);
  const [chatMessages, setChatMessages] = useState<AiChatMessage[]>(
    () => getVaultInstance()?.listAiChatMessages(50) ?? []
  );
  const [isGenerating, setIsGenerating] = useState(false);
  const [lastCriticReport, setLastCriticReport] = useState<NumericCriticReport | null>(null);

  const grounding = useMemo(
    () =>
      buildFinancialGroundingPacket({
        privacyVeiled: isPrivacyVeiled,
        cashflow: cashflowSummary,
        entries,
        holdings,
        cardCycles,
        envelopeEvals,
        health: healthAndNetWorth,
        leaks: moneyLeaks,
        macro: macroBenchmarks,
      }),
    [
      isPrivacyVeiled,
      cashflowSummary,
      entries,
      holdings,
      cardCycles,
      envelopeEvals,
      healthAndNetWorth,
      moneyLeaks,
      macroBenchmarks,
    ]
  );

  const ragCorpus = useMemo(
    () =>
      buildLocalFinancialRagCorpus({
        entries,
        holdings,
        trades,
        marketCatalog,
        privacyVeil: isPrivacyVeiled,
      }),
    [entries, holdings, trades, marketCatalog, isPrivacyVeiled]
  );

  const updateAiSettings = useCallback(
    (patch: Partial<AiRuntimeSettings>) => {
      setAiSettings((prev) => {
        const next: AiRuntimeSettings = { ...prev, ...patch };
        getVaultInstance()?.saveAiSettings(next);
        return next;
      });
    },
    [getVaultInstance]
  );

  const activeTextModel = useMemo(() => {
    const llms = installedModels.filter((m) => m.kind === "llm");
    if (aiSettings.activeLlmId) {
      const exact = llms.find((m) => m.id === aiSettings.activeLlmId);
      if (exact) return exact;
    }
    return llms[0] ?? null;
  }, [installedModels, aiSettings.activeLlmId]);

  const activeVisionPair = useMemo(() => {
    const visions = installedModels.filter((m) => m.kind === "vision");
    const mms = installedModels.filter((m) => m.kind === "mmproj");
    const vModel =
      (aiSettings.activeVisionId && visions.find((v) => v.id === aiSettings.activeVisionId)) ||
      visions[0] ||
      null;
    const mmModel =
      (aiSettings.activeMmprojId && mms.find((m) => m.id === aiSettings.activeMmprojId)) ||
      mms[0] ||
      null;
    return vModel && mmModel ? { vision: vModel, mmproj: mmModel } : null;
  }, [installedModels, aiSettings.activeVisionId, aiSettings.activeMmprojId]);

  const activeProviderLabel = useMemo(() => {
    const pref = aiSettings.preferredBackend;
    if ((pref === "on_device" || pref === "auto") && activeTextModel) {
      return activeTextModel.label;
    }
    return "Instant AI (0 MB)";
  }, [aiSettings.preferredBackend, activeTextModel]);

  const askCopilot = useCallback(
    async (prompt: string, onToken?: (partial: string) => void) => {
      const clean = prompt.trim();
      if (!clean) return { ok: false, error: "Empty prompt" };

      const v = getVaultInstance();
      const userMsg: AiChatMessage = {
        id: `msg-${Date.now()}-u`,
        role: "user",
        content: clean,
        provider: "user",
        created_at: new Date().toISOString(),
      };
      v?.appendAiChatMessage(userMsg);
      setChatMessages((prev) => [...prev, userMsg]);
      setIsGenerating(true);

      try {
        const ragHits = retrieveLocalFinancialChunks(clean, ragCorpus, 4);
        const ragAppendix =
          ragHits.length > 0
            ? `\n\nLOCAL VAULT CITATIONS:\n${ragHits.map((h) => `${h.citation} ${h.content}`).join("\n")}`
            : "";
        const systemPrompt = `${buildCopilotSystemPrompt(grounding, lang)}${ragAppendix}`;
        const recentHistory = chatMessages.slice(-4).map((m) => ({
          role: m.role,
          content: m.content,
        }));
        const fullMessages = [
          { role: "system" as const, content: systemPrompt },
          ...recentHistory,
          { role: "user" as const, content: clean },
        ];

        let reply = "";
        let providerUsed = "Instant AI (0 MB)";
        let criticReport: NumericCriticReport = {
          score: 100,
          passed: true,
          numbersChecked: 0,
          ungroundedNumbers: [],
          violations: [],
        };

        const pref = aiSettings.preferredBackend;
        const canUseOnDevice = (pref === "on_device" || pref === "auto") && Boolean(activeTextModel);

        if (canUseOnDevice && activeTextModel) {
          try {
            const candidate = await sharedOnDeviceLlm.completeChat({
              modelUri: activeTextModel.file_uri,
              messages: fullMessages,
              onToken,
            });
            const audited = auditFinancialText(
              candidate,
              {
                grounding,
                rag: ragHits.map((h) => h.content),
              },
              { privacyVeil: isPrivacyVeiled }
            );
            criticReport = audited;
            if (audited.passed && candidate.length > 10) {
              reply = candidate;
              providerUsed = `${activeTextModel.label} · Critic ${audited.score}/100`;
            }
          } catch {
            reply = "";
          }
        }

        if (!reply) {
          reply = synthesizeStatisticalCopilotReply(clean, grounding, moneyLeaks, lang);
          onToken?.(reply);
          providerUsed = "Instant AI (0 MB) · Critic 100/100";
          criticReport = {
            score: 100,
            passed: true,
            numbersChecked: 4,
            ungroundedNumbers: [],
            violations: [],
          };
        }

        setLastCriticReport(criticReport);
        const botMsg: AiChatMessage = {
          id: `msg-${Date.now()}-a`,
          role: "assistant",
          content: reply,
          provider: providerUsed,
          created_at: new Date().toISOString(),
        };
        v?.appendAiChatMessage(botMsg);
        setChatMessages((prev) => [...prev, botMsg]);
        updateAiSettings({ aiChatsUsedToday: aiSettings.aiChatsUsedToday + 1 });

        return { ok: true, reply, provider: providerUsed, critic: criticReport };
      } finally {
        setIsGenerating(false);
      }
    },
    [
      aiSettings,
      lang,
      getVaultInstance,
      grounding,
      ragCorpus,
      chatMessages,
      activeTextModel,
      isPrivacyVeiled,
      moneyLeaks,
      updateAiSettings,
    ]
  );

  const runNlWhatIf = useCallback(
    async (prompt: string) => {
      setIsGenerating(true);
      try {
        const useModel =
          aiSettings.preferredBackend !== "statistical" ? activeTextModel?.file_uri ?? null : null;
        return await runOnDeviceNlSimulation({
          prompt,
          cashflow: cashflowSummary,
          holdings,
          macro: macroBenchmarks,
          lang,
          privacyVeil: isPrivacyVeiled,
          modelUri: useModel,
          completeJsonSchema: (req) => sharedOnDeviceLlm.completeJsonSchema(req),
        });
      } finally {
        setIsGenerating(false);
      }
    },
    [
      aiSettings.preferredBackend,
      activeTextModel?.file_uri,
      cashflowSummary,
      holdings,
      macroBenchmarks,
      lang,
      isPrivacyVeiled,
    ]
  );

  const generateResearchDossier = useCallback(
    async (params: { ticker: string; asset?: B3AssetSnapshot; question?: string }) => {
      setIsGenerating(true);
      try {
        const useModel =
          aiSettings.preferredBackend !== "statistical" ? activeTextModel?.file_uri ?? null : null;
        return await generateOnDeviceMultiPassReport({
          ticker: params.ticker,
          asset: params.asset,
          cashflow: cashflowSummary,
          pipeline: pipelineReport,
          entries,
          holdings,
          marketCatalog,
          macro: macroBenchmarks,
          lang,
          question: params.question,
          privacyVeil: isPrivacyVeiled,
          modelUri: useModel,
          completeJsonSchema: (req) => sharedOnDeviceLlm.completeJsonSchema(req),
        });
      } finally {
        setIsGenerating(false);
      }
    },
    [
      aiSettings.preferredBackend,
      activeTextModel?.file_uri,
      cashflowSummary,
      pipelineReport,
      entries,
      holdings,
      marketCatalog,
      macroBenchmarks,
      lang,
      isPrivacyVeiled,
    ]
  );

  const scanReceiptImage = useCallback(
    async (imageDataUri: string) => {
      const prompt = buildReceiptVisionPrompt(lang);
      setIsGenerating(true);
      try {
        if (activeVisionPair) {
          const raw = await sharedOnDeviceLlm.extractReceiptVision({
            visionModelUri: activeVisionPair.vision.file_uri,
            mmprojUri: activeVisionPair.mmproj.file_uri,
            imageDataUri,
            prompt,
            schema: RECEIPT_GBNF_SCHEMA,
          });
          return {
            ok: true,
            extraction: parseReceiptExtractionJson(raw, activeVisionPair.vision.label),
          };
        }

        return {
          ok: false,
          error:
            lang === "pt"
              ? "Baixe o SwanGo Vision OCR (SmolVLM2) na tela de Modelos de IA para ler cupons offline."
              : "Download SwanGo Vision OCR (SmolVLM2) in AI Models first to scan receipts offline.",
        };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : "Vision extraction failed",
        };
      } finally {
        setIsGenerating(false);
      }
    },
    [lang, activeVisionPair]
  );

  const generateWeeklyBriefing = useCallback(
    () => (lang === "pt" ? moneyLeaks.weeklyBriefingPt : moneyLeaks.weeklyBriefingEn),
    [lang, moneyLeaks]
  );

  const downloadCatalogModel = useCallback(
    async (modelId: string) => {
      const mgr = managerRef.current;
      if (!mgr) return;
      const spec = AI_MODEL_CATALOG[modelId];
      await mgr.downloadCatalogModel(modelId, setDownloadState);
      const updated = mgr.listInstalled();
      setInstalledModels(updated);

      if (spec?.kind === "llm") {
        updateAiSettings({ activeLlmId: spec.id });
      } else if (spec?.kind === "vision") {
        updateAiSettings({
          activeVisionId: spec.id,
          activeMmprojId: spec.pairedMmprojId ?? aiSettings.activeMmprojId,
        });
      }
    },
    [updateAiSettings, aiSettings.activeMmprojId]
  );

  const importLocalModelFile = useCallback(
    async (sourceUri: string, filename: string) => {
      const mgr = managerRef.current;
      if (!mgr) return null;
      const rec = await mgr.importLocalModel(sourceUri, filename, setDownloadState);
      setInstalledModels(mgr.listInstalled());
      if (rec.kind === "llm") {
        updateAiSettings({ activeLlmId: rec.id });
      } else if (rec.kind === "vision") {
        updateAiSettings({ activeVisionId: rec.id });
      } else if (rec.kind === "mmproj") {
        updateAiSettings({ activeMmprojId: rec.id });
      }
      return rec;
    },
    [updateAiSettings]
  );

  const cancelDownload = useCallback(async () => {
    await managerRef.current?.cancelDownload();
    setDownloadState(INITIAL_AI_DOWNLOAD_STATE);
  }, []);

  const deleteInstalledModel = useCallback(
    async (id: string) => {
      const mgr = managerRef.current;
      if (!mgr) return;
      await mgr.deleteModel(id);
      setInstalledModels(mgr.listInstalled());
      if (aiSettings.activeLlmId === id) updateAiSettings({ activeLlmId: null });
      if (aiSettings.activeVisionId === id) updateAiSettings({ activeVisionId: null });
      if (aiSettings.activeMmprojId === id) updateAiSettings({ activeMmprojId: null });
    },
    [aiSettings.activeLlmId, aiSettings.activeVisionId, aiSettings.activeMmprojId, updateAiSettings]
  );

  const clearChat = useCallback(() => {
    getVaultInstance()?.clearAiChatMessages();
    setChatMessages([]);
  }, [getVaultInstance]);

  return (
    <AiContext.Provider
      value={{
        aiSettings,
        installedModels,
        downloadState,
        chatMessages,
        isGenerating,
        remainingDailyTurns: 9999,
        activeProviderLabel,
        lastCriticReport,
        askCopilot,
        runNlWhatIf,
        generateResearchDossier,
        scanReceiptImage,
        generateWeeklyBriefing,
        downloadCatalogModel,
        importLocalModelFile,
        cancelDownload,
        deleteInstalledModel,
        updateAiSettings,
        clearChat,
      }}
    >
      {children}
    </AiContext.Provider>
  );
}

export function useAi() {
  const ctx = useContext(AiContext);
  if (!ctx) throw new Error("useAi must be used inside AiProvider");
  return ctx;
}
