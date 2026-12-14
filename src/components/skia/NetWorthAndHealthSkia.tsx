import { Canvas, Circle, Line, Path, vec } from "@shopify/react-native-skia";
import React, { useMemo, useState } from "react";
import { LayoutChangeEvent, Text, View } from "react-native";
import type { FiveFactorHealthScore } from "../../engines/dataScience";
import { useTheme } from "../../theme/ThemeContext";
import { RADII } from "../../theme/tokens";
import { Chip } from "../ui/Chip";
import { MoneyText } from "../ui/MoneyText";
import { buildSvgBandPolygonPath, buildSvgPolylinePath } from "./skiaPath";

export function NetWorthAndHealthSkia({
  data,
  lang = "pt",
}: {
  data: FiveFactorHealthScore;
  lang?: "en" | "pt";
}) {
  const { theme } = useTheme();
  const c = theme.colors;
  const [mode, setMode] = useState<"radar" | "networth">("radar");
  const [width, setWidth] = useState(320);

  const handleLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (w > 40) setWidth(w);
  };

  const radarSize = 206;
  const center = radarSize / 2;
  const maxR = 76;

  const factors = [
    { key: "liquidity", label: lang === "pt" ? "Liquidez" : "Liquidity", val: data.liquidity },
    { key: "velocity", label: lang === "pt" ? "Ritmo" : "Velocity", val: data.velocity },
    { key: "leverage", label: lang === "pt" ? "Crédito" : "Leverage", val: data.leverage },
    { key: "momentum", label: lang === "pt" ? "Poupança" : "Momentum", val: data.momentum },
    { key: "diversification", label: lang === "pt" ? "Diversif." : "Diversif.", val: data.diversification },
  ];

  const radarPoly = useMemo(() => {
    const pts = factors.map((f, i) => {
      const ang = -Math.PI / 2 + (i * 2 * Math.PI) / factors.length;
      const r = (Math.max(8, f.val) / 100) * maxR;
      return { x: center + r * Math.cos(ang), y: center + r * Math.sin(ang) };
    });
    return buildSvgPolylinePath(pts, true);
  }, [data]);

  const nwHeight = 144;
  const nwPad = 14;
  const { nwLinePath, nwAreaPath, nwDots } = useMemo(() => {
    const pts = data.netWorthSeries;
    if (pts.length === 0) {
      const e = buildSvgPolylinePath([]);
      return { nwLinePath: e, nwAreaPath: e, nwDots: [] as Array<{ x: number; y: number; val: number; label: string }> };
    }
    const maxV = Math.max(100, ...pts.map((p) => p.netWorthBrl));
    const usableW = Math.max(1, width - nwPad * 2);
    const usableH = nwHeight - nwPad * 2;
    const stepX = pts.length > 1 ? usableW / (pts.length - 1) : 0;

    const upper = pts.map((p, i) => ({
      x: nwPad + i * stepX,
      y: nwHeight - nwPad - (p.netWorthBrl / maxV) * usableH,
      val: p.netWorthBrl,
      label: p.label,
    }));
    const base = pts.map((_, i) => ({
      x: nwPad + i * stepX,
      y: nwHeight - nwPad,
    }));

    return {
      nwLinePath: buildSvgPolylinePath(upper, false),
      nwAreaPath: buildSvgBandPolygonPath(upper, base),
      nwDots: upper,
    };
  }, [data.netWorthSeries, width]);

  const latestNw = data.netWorthSeries[data.netWorthSeries.length - 1]?.netWorthBrl ?? 0;

  return (
    <View style={{ gap: 10 }} onLayout={handleLayout}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
        <View style={{ flexDirection: "row", gap: 6 }}>
          <Chip
            label={lang === "pt" ? "Saúde 5D" : "5D Health"}
            selected={mode === "radar"}
            onPress={() => setMode("radar")}
          />
          <Chip
            label={lang === "pt" ? "Patrimônio" : "Net Worth"}
            selected={mode === "networth"}
            onPress={() => setMode("networth")}
          />
        </View>
        <Text style={{ fontSize: 13, fontWeight: "900", color: c.accent }}>
          {data.overallScore}/100
        </Text>
      </View>

      {mode === "radar" ? (
        <View style={{ alignItems: "center", gap: 8 }}>
          <Canvas style={{ width: radarSize, height: radarSize }}>
            {[0.33, 0.66, 1].map((scale) => {
              const ringPts = factors.map((_, i) => {
                const ang = -Math.PI / 2 + (i * 2 * Math.PI) / factors.length;
                const r = maxR * scale;
                return { x: center + r * Math.cos(ang), y: center + r * Math.sin(ang) };
              });
              return (
                <Path
                  key={scale}
                  path={buildSvgPolylinePath(ringPts, true)}
                  style="stroke"
                  strokeWidth={1}
                  color={c.borderSubtle}
                />
              );
            })}
            {factors.map((_, i) => {
              const ang = -Math.PI / 2 + (i * 2 * Math.PI) / factors.length;
              return (
                <Line
                  key={i}
                  p1={vec(center, center)}
                  p2={vec(center + maxR * Math.cos(ang), center + maxR * Math.sin(ang))}
                  color={c.borderSubtle}
                  strokeWidth={1}
                />
              );
            })}
            <Path path={radarPoly} color={c.accentSoft} />
            <Path path={radarPoly} style="stroke" strokeWidth={2.5} color={c.accent} />
          </Canvas>
          <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 8 }}>
            {factors.map((f) => (
              <View
                key={f.key}
                style={{
                  backgroundColor: c.bgElevated,
                  paddingHorizontal: 8,
                  paddingVertical: 4,
                  borderRadius: RADII.sm,
                }}
              >
                <Text style={{ fontSize: 10, color: c.textSecondary, fontWeight: "700" }}>
                  {f.label}: {f.val}
                </Text>
              </View>
            ))}
          </View>
        </View>
      ) : (
        <View style={{ gap: 8 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <Text style={{ fontSize: 11, color: c.textMuted }}>
              {lang === "pt" ? "Patrimônio líquido estimado (6m)" : "Estimated Net Worth (6m)"}
            </Text>
            <MoneyText value={latestNw} style={{ fontSize: 15, fontWeight: "800", color: c.accent }} />
          </View>
          <Canvas style={{ width, height: nwHeight }}>
            <Path path={nwAreaPath} color={c.accentSoft} />
            <Path path={nwLinePath} style="stroke" strokeWidth={2.5} color={c.accent} strokeCap="round" />
            {nwDots.map((d) => (
              <Circle key={d.label} cx={d.x} cy={d.y} r={3.5} color={c.cyan} />
            ))}
          </Canvas>
        </View>
      )}
    </View>
  );
}
