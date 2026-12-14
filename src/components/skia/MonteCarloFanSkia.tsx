import { Canvas, Circle, DashPathEffect, Line, Path, vec } from "@shopify/react-native-skia";
import * as Haptics from "expo-haptics";
import React, { useMemo, useState } from "react";
import { LayoutChangeEvent, PanResponder, Text, View } from "react-native";
import type { MonteCarloRunwayResult } from "../../engines/dataScience";
import { useTheme } from "../../theme/ThemeContext";
import { RADII } from "../../theme/tokens";
import { MoneyText } from "../ui/MoneyText";
import { buildSvgBandPolygonPath, buildSvgPolylinePath } from "./skiaPath";

export function MonteCarloFanSkia({
  result,
  lang = "pt",
  onScrubStateChange,
}: {
  result: MonteCarloRunwayResult;
  lang?: "en" | "pt";
  onScrubStateChange?: (active: boolean) => void;
}) {
  const { theme } = useTheme();
  const c = theme.colors;
  const [width, setWidth] = useState(320);
  const [activeIdx, setActiveIdx] = useState(11);
  const height = 166;
  const padX = 14;
  const padY = 18;

  const handleLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (w > 40) setWidth(w);
  };

  const months = result.months;
  const safeIdx = Math.max(0, Math.min(months.length - 1, activeIdx));
  const selected = months[safeIdx];

  const updateIdxFromX = (x: number) => {
    if (months.length <= 1) return;
    const usable = Math.max(1, width - padX * 2);
    const ratio = Math.max(0, Math.min(1, (x - padX) / usable));
    const next = Math.round(ratio * (months.length - 1));
    if (next !== activeIdx) {
      setActiveIdx(next);
      void Haptics.selectionAsync();
    }
  };

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: (evt) => {
          onScrubStateChange?.(true);
          updateIdxFromX(evt.nativeEvent.locationX);
        },
        onPanResponderMove: (evt) => updateIdxFromX(evt.nativeEvent.locationX),
        onPanResponderRelease: () => onScrubStateChange?.(false),
        onPanResponderTerminate: () => onScrubStateChange?.(false),
      }),
    [width, months.length, activeIdx, onScrubStateChange]
  );

  const { bandPath, medianPath, reserveY, cursorX, cursorY } = useMemo(() => {
    if (months.length === 0) {
      const empty = buildSvgPolylinePath([]);
      return { bandPath: empty, medianPath: empty, reserveY: height - padY, cursorX: padX, cursorY: height - padY };
    }
    const maxYVal = Math.max(500, result.reserveFloorBrl * 1.15, ...months.map((m) => m.p90Brl));
    const usableW = Math.max(1, width - padX * 2);
    const usableH = height - padY * 2;
    const stepX = months.length > 1 ? usableW / (months.length - 1) : 0;

    const upperPts = months.map((m, i) => ({
      x: padX + i * stepX,
      y: height - padY - (m.p90Brl / maxYVal) * usableH,
    }));
    const lowerPts = months.map((m, i) => ({
      x: padX + i * stepX,
      y: height - padY - (m.p10Brl / maxYVal) * usableH,
    }));
    const midPts = months.map((m, i) => ({
      x: padX + i * stepX,
      y: height - padY - (m.p50Brl / maxYVal) * usableH,
    }));

    const resY = height - padY - Math.min(1, result.reserveFloorBrl / maxYVal) * usableH;

    return {
      bandPath: buildSvgBandPolygonPath(upperPts, lowerPts),
      medianPath: buildSvgPolylinePath(midPts, false),
      reserveY: resY,
      cursorX: midPts[safeIdx]?.x ?? padX,
      cursorY: midPts[safeIdx]?.y ?? height - padY,
    };
  }, [months, result.reserveFloorBrl, width, safeIdx]);

  if (!selected) return null;

  return (
    <View style={{ gap: 10 }}>
      <View
        style={{
          flexDirection: "row",
          justifyContent: "space-between",
          backgroundColor: c.bgElevated,
          borderRadius: RADII.md,
          padding: 10,
        }}
      >
        <View>
          <Text style={{ fontSize: 10, color: c.textMuted }}>
            {selected.label} · {lang === "pt" ? "Conservador" : "Conservative"}
          </Text>
          <MoneyText value={selected.p10Brl} style={{ fontSize: 12, fontWeight: "700", color: c.amber }} />
        </View>
        <View style={{ alignItems: "center" }}>
          <Text style={{ fontSize: 10, color: c.accentText }}>
            {lang === "pt" ? "Esperado" : "Expected"}
          </Text>
          <MoneyText value={selected.p50Brl} style={{ fontSize: 14, fontWeight: "900", color: c.accent }} />
        </View>
        <View style={{ alignItems: "flex-end" }}>
          <Text style={{ fontSize: 10, color: c.textMuted }}>
            {lang === "pt" ? "Otimista" : "Optimistic"}
          </Text>
          <MoneyText value={selected.p90Brl} style={{ fontSize: 12, fontWeight: "700", color: c.cyan }} />
        </View>
      </View>

      <View onLayout={handleLayout} {...panResponder.panHandlers} style={{ width: "100%", height }}>
        <Canvas style={{ width, height }}>
          <Path path={bandPath} color={c.cyanSoft} />
          {result.reserveFloorBrl > 0 && (
            <Line p1={vec(padX, reserveY)} p2={vec(width - padX, reserveY)} color={c.amber} strokeWidth={1.2}>
              <DashPathEffect intervals={[5, 4]} />
            </Line>
          )}
          <Path path={medianPath} style="stroke" strokeWidth={2.6} color={c.accent} strokeCap="round" strokeJoin="round" />
          <Line p1={vec(cursorX, padY)} p2={vec(cursorX, height - padY)} color={c.borderStrong} strokeWidth={1} />
          <Circle cx={cursorX} cy={cursorY} r={5} color={c.accent} />
        </Canvas>
      </View>

      <Text style={{ fontSize: 11, color: c.textMuted, textAlign: "center" }}>
        {result.pathsRun} {lang === "pt" ? "trajetórias estocásticas" : "stochastic paths"} · {lang === "pt" ? "Sobrevivência reserva" : "Reserve survival"}: {result.reserveSurvivalProbPct}%
      </Text>
    </View>
  );
}
