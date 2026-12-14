import { Canvas, Circle, Line, Path, RoundedRect, Skia, vec } from "@shopify/react-native-skia";
import * as Haptics from "expo-haptics";
import React, { useMemo, useState } from "react";
import { LayoutChangeEvent, PanResponder, Text, View } from "react-native";
import type { MonthlyRunwayProjection } from "../../engines/types";
import { useTheme } from "../../theme/ThemeContext";
import { MoneyText } from "../ui/MoneyText";
import { buildSvgPolylinePath } from "./skiaPath";

export function RunwayScrubberChart({
  data,
  lang = "pt",
  onScrubStateChange,
}: {
  data: MonthlyRunwayProjection[];
  lang?: "en" | "pt";
  onScrubStateChange?: (active: boolean) => void;
}) {
  const { theme } = useTheme();
  const c = theme.colors;
  const [width, setWidth] = useState(320);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const height = 148;
  const padX = 14;
  const padY = 18;

  const safeData = data.length > 0 ? data : [];
  const activeIdx = Math.max(0, Math.min(safeData.length - 1, selectedIndex));
  const active = safeData[activeIdx];

  const handleLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (w > 40) setWidth(w);
  };

  const updateIndexFromX = (x: number) => {
    if (safeData.length <= 1) return;
    const usableW = Math.max(1, width - padX * 2);
    const ratio = Math.max(0, Math.min(1, (x - padX) / usableW));
    const idx = Math.round(ratio * (safeData.length - 1));
    if (idx !== selectedIndex) {
      setSelectedIndex(idx);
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
          updateIndexFromX(evt.nativeEvent.locationX);
        },
        onPanResponderMove: (evt) => updateIndexFromX(evt.nativeEvent.locationX),
        onPanResponderRelease: () => onScrubStateChange?.(false),
        onPanResponderTerminate: () => onScrubStateChange?.(false),
      }),
    [width, safeData.length, selectedIndex, onScrubStateChange]
  );

  const { linePath, bars, cursorX, cursorY } = useMemo(() => {
    if (safeData.length === 0) {
      return { linePath: Skia.Path.Make(), bars: [], cursorX: padX, cursorY: height - padY };
    }
    const maxCash = Math.max(100, ...safeData.map((d) => d.projected_free_cash_brl));
    const maxInst = Math.max(100, ...safeData.map((d) => d.committed_installments_brl));
    const maxScale = Math.max(maxCash, maxInst);

    const usableW = Math.max(1, width - padX * 2);
    const usableH = height - padY * 2;
    const stepX = safeData.length > 1 ? usableW / (safeData.length - 1) : 0;
    const barW = Math.max(6, Math.min(14, usableW / Math.max(1, safeData.length * 1.9)));

    const linePts: Array<{ x: number; y: number }> = [];
    const outBars: Array<{ x: number; y: number; w: number; h: number }> = [];
    let cX = padX;
    let cY = height - padY;

    safeData.forEach((pt, idx) => {
      const x = padX + idx * stepX;
      const y = height - padY - (pt.projected_free_cash_brl / maxScale) * usableH;
      linePts.push({ x, y });

      const instH = Math.max(3, (pt.committed_installments_brl / maxScale) * usableH);
      outBars.push({
        x: x - barW / 2,
        y: height - padY - instH,
        w: barW,
        h: instH,
      });

      if (idx === activeIdx) {
        cX = x;
        cY = y;
      }
    });

    return { linePath: buildSvgPolylinePath(linePts, false), bars: outBars, cursorX: cX, cursorY: cY };
  }, [safeData, width, activeIdx]);

  if (!active) return null;

  return (
    <View style={{ gap: 10 }}>
      <View
        style={{
          flexDirection: "row",
          justifyContent: "space-between",
          alignItems: "center",
          backgroundColor: c.bgElevated,
          borderRadius: 12,
          paddingHorizontal: 12,
          paddingVertical: 9,
          borderWidth: 1,
          borderColor: c.borderSubtle,
        }}
      >
        <View>
          <Text style={{ fontSize: 11, fontWeight: "700", color: c.textMuted }}>{active.month_label}</Text>
          <MoneyText value={active.projected_free_cash_brl} style={{ fontSize: 15, fontWeight: "800" }} />
        </View>
        <View style={{ alignItems: "flex-end" }}>
          <Text style={{ fontSize: 11, color: c.amber, fontWeight: "700" }}>
            {lang === "pt" ? "Parcelas" : "Installments"}:{" "}
            <MoneyText value={active.committed_installments_brl} style={{ fontSize: 11, color: c.amber, fontWeight: "700" }} />
          </Text>
          <Text style={{ fontSize: 11, color: c.cyan, fontWeight: "700" }}>
            {lang === "pt" ? "Limite" : "Credit"}:{" "}
            <MoneyText value={active.available_credit_brl} style={{ fontSize: 11, color: c.cyan, fontWeight: "700" }} />
          </Text>
        </View>
      </View>

      <View onLayout={handleLayout} {...panResponder.panHandlers} style={{ width: "100%", height }}>
        <Canvas style={{ width, height }}>
          {bars.map((b, idx) => (
            <RoundedRect
              key={idx}
              x={b.x}
              y={b.y}
              width={b.w}
              height={b.h}
              r={3}
              color={idx === activeIdx ? c.amber : `${c.amber}55`}
            />
          ))}
          <Path path={linePath} style="stroke" strokeWidth={3} color={c.accent} strokeCap="round" strokeJoin="round" />
          <Line
            p1={vec(cursorX, padY - 6)}
            p2={vec(cursorX, height - padY)}
            color={c.borderStrong}
            strokeWidth={1.5}
          />
          <Circle cx={cursorX} cy={cursorY} r={6} color={c.accent} />
          <Circle cx={cursorX} cy={cursorY} r={3} color={c.bgCanvas} />
        </Canvas>
      </View>
    </View>
  );
}
