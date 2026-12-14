import { Canvas, Line, Path, RoundedRect, vec } from "@shopify/react-native-skia";
import React, { useMemo, useState } from "react";
import { LayoutChangeEvent, Text, View } from "react-native";
import type { AssetClass, NormalizedAssetSeries } from "../../engines/types";
import { useTheme } from "../../theme/ThemeContext";
import { buildSvgPolylinePath } from "./skiaPath";

const SERIES_COLORS = ["#10B981", "#06B6D4", "#F59E0B", "#A78BFA", "#F43F5E", "#38BDF8"];

export function NormalizedCompareSkia({ series }: { series: NormalizedAssetSeries[] }) {
  const { theme } = useTheme();
  const c = theme.colors;
  const [width, setWidth] = useState(320);
  const height = 160;
  const pad = 16;

  const handleLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (w > 40) setWidth(w);
  };

  const paths = useMemo(() => {
    if (series.length === 0) return [];
    const allPrices = series.flatMap((s) => s.normalized_100.map((p) => p.price));
    const minP = Math.min(...allPrices, 80);
    const maxP = Math.max(...allPrices, 120);
    const span = Math.max(1, maxP - minP);

    return series.map((s, idx) => {
      const pts = s.normalized_100;
      const usableW = Math.max(1, width - pad * 2);
      const usableH = height - pad * 2;
      const polyPts = pts.map((pt, i) => ({
        x: pad + (pts.length > 1 ? (i / (pts.length - 1)) * usableW : usableW / 2),
        y: height - pad - ((pt.price - minP) / span) * usableH,
      }));
      return {
        ticker: s.ticker,
        color: SERIES_COLORS[idx % SERIES_COLORS.length],
        path: buildSvgPolylinePath(polyPts, false),
      };
    });
  }, [series, width]);

  if (series.length === 0) return null;

  return (
    <View style={{ gap: 8 }}>
      <View onLayout={handleLayout} style={{ width: "100%", height }}>
        <Canvas style={{ width, height }}>
          <Line p1={vec(pad, height / 2)} p2={vec(width - pad, height / 2)} color={c.borderSubtle} strokeWidth={1} />
          {paths.map((item) => (
            <Path
              key={item.ticker}
              path={item.path}
              style="stroke"
              strokeWidth={2.5}
              color={item.color}
              strokeCap="round"
              strokeJoin="round"
            />
          ))}
        </Canvas>
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
        {series.map((s, idx) => (
          <Text
            key={s.ticker}
            style={{
              fontSize: 11,
              fontWeight: "700",
              color: SERIES_COLORS[idx % SERIES_COLORS.length],
              fontVariant: ["tabular-nums"],
            }}
          >
            ● {s.ticker} ({s.total_return_12m_pct >= 0 ? "+" : ""}
            {s.total_return_12m_pct.toFixed(1)}%)
          </Text>
        ))}
      </View>
    </View>
  );
}

export function AssetRadarSkia({ series }: { series: NormalizedAssetSeries[] }) {
  const { theme } = useTheme();
  const c = theme.colors;
  const size = 210;
  const center = size / 2;
  const maxR = 76;
  const axes: Array<keyof NormalizedAssetSeries["radar_scores"]> = [
    "valuation",
    "profitability",
    "income",
    "solvency",
    "growth",
  ];

  const polygons = useMemo(() => {
    return series.slice(0, 3).map((s, sIdx) => {
      const polyPts = axes.map((axis, i) => {
        const angle = -Math.PI / 2 + (i * 2 * Math.PI) / axes.length;
        const r = (Math.max(10, s.radar_scores[axis]) / 100) * maxR;
        return { x: center + r * Math.cos(angle), y: center + r * Math.sin(angle) };
      });
      return {
        ticker: s.ticker,
        color: SERIES_COLORS[sIdx],
        path: buildSvgPolylinePath(polyPts, true),
      };
    });
  }, [series]);

  if (series.length === 0) return null;

  return (
    <View style={{ alignItems: "center", gap: 6 }}>
      <Canvas style={{ width: size, height: size }}>
        {[0.33, 0.66, 1].map((scale) => {
          const ringPts = axes.map((_, i) => {
            const angle = -Math.PI / 2 + (i * 2 * Math.PI) / axes.length;
            const r = maxR * scale;
            return { x: center + r * Math.cos(angle), y: center + r * Math.sin(angle) };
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
        {polygons.map((poly) => (
          <React.Fragment key={poly.ticker}>
            <Path path={poly.path} color={`${poly.color}28`} />
            <Path path={poly.path} style="stroke" strokeWidth={2} color={poly.color} />
          </React.Fragment>
        ))}
      </Canvas>
      <Text style={{ fontSize: 10, color: c.textMuted }}>
        Valuation • Profitability • Income • Solvency • Growth
      </Text>
    </View>
  );
}

export function AllocationBarsSkia({
  actual,
  target,
}: {
  actual: Record<AssetClass, number>;
  target: Record<AssetClass, number>;
}) {
  const { theme } = useTheme();
  const c = theme.colors;
  const [barWidth, setBarWidth] = React.useState(300);
  const classes: AssetClass[] = ["STOCK", "FII", "ETF", "BDR", "CRYPTO", "US_STOCK"];

  return (
    <View
      style={{ gap: 8 }}
      onLayout={(e) => {
        const w = e.nativeEvent.layout.width;
        if (w > 40) setBarWidth(w);
      }}
    >
      {classes.map((cls) => {
        const act = actual[cls] ?? 0;
        const tgt = target[cls] ?? 0;
        if (act === 0 && tgt === 0) return null;
        return (
          <View key={cls} style={{ gap: 4 }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
              <Text style={{ fontSize: 11, fontWeight: "700", color: c.textSecondary }}>{cls}</Text>
              <Text style={{ fontSize: 11, fontWeight: "700", color: c.textMuted, fontVariant: ["tabular-nums"] }}>
                {act.toFixed(1)}% / {tgt}%
              </Text>
            </View>
            <Canvas style={{ width: "100%", height: 10 }}>
              <RoundedRect x={0} y={1} width={barWidth} height={8} r={4} color={c.orbTrack} />
              <RoundedRect x={0} y={1} width={Math.max(4, (act / 100) * barWidth)} height={8} r={4} color={c.accent} />
              <Line
                p1={vec((tgt / 100) * barWidth, 0)}
                p2={vec((tgt / 100) * barWidth, 10)}
                color={c.amber}
                strokeWidth={2}
              />
            </Canvas>
          </View>
        );
      })}
    </View>
  );
}
