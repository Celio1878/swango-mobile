import { Canvas, Circle, Group, Path, RadialGradient, vec } from "@shopify/react-native-skia";
import * as Haptics from "expo-haptics";
import React, { useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";
import type { FinanceTrafficLight } from "../../engines/types";
import { useTheme } from "../../theme/ThemeContext";
import { MoneyText } from "../ui/MoneyText";
import { buildSvgArcPath } from "./skiaPath";

function createArcPath(cx: number, cy: number, radius: number, progress: number) {
  return buildSvgArcPath(cx, cy, radius, progress);
}

export function FinancialPulseOrb({
  freeCashBrl,
  reserveBrl,
  reserveTargetMonths,
  reserveCoverageMonths,
  creditLimitBrl,
  creditUsedBrl,
  monthlySurplusBrl,
  trafficLight,
  hasUserData,
  lang = "pt",
}: {
  freeCashBrl: number;
  reserveBrl: number;
  reserveTargetMonths: number;
  reserveCoverageMonths: number;
  creditLimitBrl: number;
  creditUsedBrl: number;
  monthlySurplusBrl: number;
  trafficLight: FinanceTrafficLight;
  hasUserData: boolean;
  lang?: "en" | "pt";
}) {
  const { theme } = useTheme();
  const c = theme.colors;
  const [focusIdx, setFocusIdx] = useState(0);

  const size = 228;
  const center = size / 2;

  const cashProgress = hasUserData ? Math.min(1, Math.max(0.12, freeCashBrl > 0 ? 0.85 : 0.15)) : 0.08;
  const reserveProgress =
    reserveTargetMonths > 0
      ? Math.min(1, Math.max(0.05, reserveCoverageMonths / reserveTargetMonths))
      : reserveBrl > 0
        ? 0.9
        : 0.06;
  const creditAvailRatio =
    creditLimitBrl > 0 ? Math.max(0.05, Math.min(1, (creditLimitBrl - creditUsedBrl) / creditLimitBrl)) : 0.75;

  const auraColor =
    !hasUserData
      ? c.cyan
      : trafficLight === "GREEN"
        ? c.accent
        : trafficLight === "YELLOW"
          ? c.amber
          : c.rose;

  const outerArc = useMemo(() => createArcPath(center, center, 96, cashProgress), [center, cashProgress]);
  const midArc = useMemo(() => createArcPath(center, center, 78, reserveProgress), [center, reserveProgress]);
  const innerArc = useMemo(() => createArcPath(center, center, 60, creditAvailRatio), [center, creditAvailRatio]);

  const metrics = [
    {
      label: lang === "pt" ? "Caixa Livre" : "Free Cash",
      value: freeCashBrl,
      sub:
        lang === "pt"
          ? `Sobra: R$ ${monthlySurplusBrl.toFixed(0)}/mês`
          : `Surplus: R$ ${monthlySurplusBrl.toFixed(0)}/mo`,
    },
    {
      label: lang === "pt" ? "Reserva Protegida" : "Protected Reserve",
      value: reserveBrl,
      sub: `${reserveCoverageMonths.toFixed(1)} / ${reserveTargetMonths}m`,
    },
    {
      label: lang === "pt" ? "Limite Disponível" : "Available Credit",
      value: Math.max(0, creditLimitBrl - creditUsedBrl),
      sub:
        creditLimitBrl > 0
          ? `${Math.round((creditUsedBrl / creditLimitBrl) * 100)}% ${lang === "pt" ? "usado" : "used"}`
          : "—",
    },
  ];

  const active = metrics[focusIdx % metrics.length];

  return (
    <Pressable
      onPress={() => {
        void Haptics.selectionAsync();
        setFocusIdx((p) => (p + 1) % metrics.length);
      }}
      style={{ alignItems: "center", justifyContent: "center" }}
    >
      <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
        <Canvas style={{ width: size, height: size }}>
          <Circle cx={center} cy={center} r={92}>
            <RadialGradient
              c={vec(center, center)}
              r={92}
              colors={[`${auraColor}30`, `${auraColor}05`, "transparent"]}
            />
          </Circle>

          <Group style="stroke" strokeCap="round">
            <Circle cx={center} cy={center} r={96} color={c.orbTrack} strokeWidth={11} />
            <Path path={outerArc} color={c.accent} strokeWidth={11} />

            <Circle cx={center} cy={center} r={78} color={c.orbTrack} strokeWidth={10} />
            <Path path={midArc} color={c.cyan} strokeWidth={10} />

            <Circle cx={center} cy={center} r={60} color={c.orbTrack} strokeWidth={9} />
            <Path path={innerArc} color={trafficLight === "RED" ? c.rose : c.amber} strokeWidth={9} />
          </Group>
        </Canvas>

        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            alignItems: "center",
            justifyContent: "center",
            width: 102,
          }}
        >
          <Text style={{ fontSize: 10, fontWeight: "700", color: c.textMuted, textTransform: "uppercase" }}>
            {active.label}
          </Text>
          <MoneyText
            value={active.value}
            style={{ fontSize: 15, fontWeight: "800", marginTop: 2 }}
          />
          <Text style={{ fontSize: 10, color: auraColor, fontWeight: "700", marginTop: 2 }}>
            {active.sub}
          </Text>
        </View>
      </View>

      <View style={{ flexDirection: "row", gap: 14, marginTop: 6 }}>
        <Text style={{ fontSize: 11, fontWeight: "700", color: c.accent }}>● {metrics[0].label}</Text>
        <Text style={{ fontSize: 11, fontWeight: "700", color: c.cyan }}>● {metrics[1].label}</Text>
        <Text style={{ fontSize: 11, fontWeight: "700", color: c.amber }}>● {metrics[2].label}</Text>
      </View>
    </Pressable>
  );
}
