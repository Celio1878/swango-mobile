import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import React, { useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, ScrollView, Switch, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Badge, Button, Card, ScreenHeader } from "../../src/components/ui";
import { useVault } from "../../src/context/VaultContext";
import type { MobileMarketReloadReport } from "../../src/services/publicMarketFeed";
import { useTheme } from "../../src/theme/ThemeContext";
import { RADII } from "../../src/theme/tokens";

export default function MarketReloadModal() {
  const { i18n } = useTranslation();
  const { theme } = useTheme();
  const c = theme.colors;
  const insets = useSafeAreaInsets();
  const lang: "en" | "pt" = i18n.language?.startsWith("pt") ? "pt" : "en";

  const { compareTickers, lastMarketReloadAt, reloadMarketsDetailed } = useVault();

  const [scope, setScope] = useState<"quick" | "full">("quick");
  const [bcbEnabled, setBcbEnabled] = useState(true);
  const [equitiesEnabled, setEquitiesEnabled] = useState(true);
  const [cryptoEnabled, setCryptoEnabled] = useState(true);
  const [running, setRunning] = useState(false);
  const [logs, setLogs] = useState<Array<{ step: string; detail: string }>>([]);
  const [report, setReport] = useState<MobileMarketReloadReport | null>(null);

  const handleRunReload = async () => {
    setRunning(true);
    setLogs([]);
    setReport(null);
    try {
      const out = await reloadMarketsDetailed({
        scope,
        sources: { bcb: bcbEnabled, equities: equitiesEnabled, crypto: cryptoEnabled },
        tickers: compareTickers,
        onStep: (ev) => setLogs((prev) => [...prev, ev]),
      });
      setReport(out);
    } finally {
      setRunning(false);
    }
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.bgCanvas }}
      contentContainerStyle={{
        paddingTop: insets.top + 12,
        paddingHorizontal: 16,
        paddingBottom: 48,
        gap: 14,
      }}
    >
      <ScreenHeader
        title={lang === "pt" ? "Recarregar Mercados" : "Reload Markets"}
        subtitle={
          lastMarketReloadAt
            ? `${lang === "pt" ? "Última sinc." : "Last sync"}: ${lastMarketReloadAt.slice(11, 19)}`
            : lang === "pt"
              ? "Feeds HTTPS diretos (BCB · Yahoo · Binance)"
              : "Direct HTTPS feeds (BCB · Yahoo · Binance)"
        }
        rightSlot={
          <Pressable onPress={() => router.back()} hitSlop={10}>
            <Ionicons name="close" size={24} color={c.textPrimary} />
          </Pressable>
        }
      />

      <Card style={{ gap: 10 }}>
        <Text style={{ fontSize: 13, fontWeight: "800", color: c.textPrimary }}>
          {lang === "pt" ? "Modo de Atualização" : "Reload Scope"}
        </Text>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Pressable
            onPress={() => setScope("quick")}
            style={{
              flex: 1,
              padding: 12,
              borderRadius: RADII.md,
              borderWidth: 1,
              borderColor: scope === "quick" ? c.accent : c.borderSubtle,
              backgroundColor: scope === "quick" ? c.accentSoft : c.bgElevated,
            }}
          >
            <Text style={{ fontSize: 13, fontWeight: "800", color: c.textPrimary }}>
              {lang === "pt" ? "Quick Sync" : "Quick Sync"}
            </Text>
            <Text style={{ fontSize: 11, color: c.textMuted, marginTop: 2 }}>
              {lang === "pt" ? "Carteira + Radar + Macro" : "Holdings + Watchlist + Macro"}
            </Text>
          </Pressable>

          <Pressable
            onPress={() => setScope("full")}
            style={{
              flex: 1,
              padding: 12,
              borderRadius: RADII.md,
              borderWidth: 1,
              borderColor: scope === "full" ? c.accent : c.borderSubtle,
              backgroundColor: scope === "full" ? c.accentSoft : c.bgElevated,
            }}
          >
            <Text style={{ fontSize: 13, fontWeight: "800", color: c.textPrimary }}>
              {lang === "pt" ? "Universo Completo" : "Full Universe"}
            </Text>
            <Text style={{ fontSize: 11, color: c.textMuted, marginTop: 2 }}>
              {lang === "pt" ? "BCB + B3 Core + FIIs + Cripto" : "BCB + Core B3 + FIIs + Crypto"}
            </Text>
          </Pressable>
        </View>
      </Card>

      <Card style={{ gap: 10 }}>
        <Text style={{ fontSize: 13, fontWeight: "800", color: c.textPrimary }}>
          {lang === "pt" ? "Fontes Externas" : "External Data Sources"}
        </Text>

        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <Text style={{ fontSize: 12, color: c.textSecondary }}>
            {lang === "pt" ? "Banco Central SGS (SELIC, CDI, IPCA, PTAX)" : "BCB SGS Macro (SELIC, CDI, IPCA, PTAX)"}
          </Text>
          <Switch value={bcbEnabled} onValueChange={setBcbEnabled} />
        </View>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <Text style={{ fontSize: 12, color: c.textSecondary }}>
            {lang === "pt" ? "Ações B3, FIIs, ETFs & EUA (.SA / US)" : "B3 Equities, FIIs, ETFs & US Stocks"}
          </Text>
          <Switch value={equitiesEnabled} onValueChange={setEquitiesEnabled} />
        </View>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <Text style={{ fontSize: 12, color: c.textSecondary }}>
            {lang === "pt" ? "Criptoativos Spot (Binance / Coinbase)" : "Crypto Spot OHLCV (Binance / Coinbase)"}
          </Text>
          <Switch value={cryptoEnabled} onValueChange={setCryptoEnabled} />
        </View>
      </Card>

      <Button
        title={
          running
            ? lang === "pt"
              ? "Atualizando dados locais..."
              : "Reloading local market cache..."
            : lang === "pt"
              ? "Executar Recarregamento Agora"
              : "Run Manual Reload Now"
        }
        loading={running}
        onPress={() => void handleRunReload()}
      />

      {logs.length > 0 && (
        <Card style={{ gap: 6 }}>
          <Text style={{ fontSize: 12, fontWeight: "800", color: c.textPrimary }}>
            {lang === "pt" ? "Progresso" : "Pipeline Progress"}
          </Text>
          {logs.map((l, idx) => (
            <Text key={idx} style={{ fontSize: 11, color: c.textMuted }}>
              • [{l.step}] {l.detail}
            </Text>
          ))}
        </Card>
      )}

      {report && (
        <Card style={{ gap: 8 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <Text style={{ fontSize: 13, fontWeight: "800", color: c.accent }}>
              {lang === "pt" ? "Recarregamento Concluído" : "Reload Complete"}
            </Text>
            <Badge label={`${(report.elapsedMs / 1000).toFixed(1)}s`} tone="accent" />
          </View>
          <Text style={{ fontSize: 12, color: c.textSecondary }}>
            {`BCB=${report.counts.bcbOk ? "OK" : "OFFLINE"} · Equities=${report.counts.equities} · Crypto=${report.counts.crypto}`}
          </Text>
        </Card>
      )}
    </ScrollView>
  );
}
