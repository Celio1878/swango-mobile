import { Canvas, Line, RoundedRect, vec } from "@shopify/react-native-skia";
import React, { useState } from "react";
import { LayoutChangeEvent, Text, View } from "react-native";
import type { VarianceAndAnomaliesData } from "../../engines/dataScience";
import { useTheme } from "../../theme/ThemeContext";
import { RADII } from "../../theme/tokens";
import { Badge } from "../ui/Badge";

export function VarianceWaterfallSkia({
  data,
  lang = "pt",
}: {
  data: VarianceAndAnomaliesData;
  lang?: "en" | "pt";
}) {
  const { theme } = useTheme();
  const c = theme.colors;
  const [width, setWidth] = useState(300);

  const handleLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (w > 40) setWidth(w);
  };

  const maxAbs = Math.max(100, ...data.bars.map((b) => Math.abs(b.deltaBrl)));

  return (
    <View style={{ gap: 10 }} onLayout={handleLayout}>
      {data.bars.length === 0 ? (
        <Text style={{ fontSize: 12, color: c.textMuted }}>
          {lang === "pt"
            ? "Adicione lançamentos em ao menos 1 categoria para comparar variância mensal."
            : "Log categorized expenses to compute MoM variance bridges."}
        </Text>
      ) : (
        data.bars.map((bar) => {
          const halfW = width / 2;
          const barW = Math.max(4, (Math.abs(bar.deltaBrl) / maxAbs) * (halfW - 12));
          const x = bar.deltaBrl >= 0 ? halfW : halfW - barW;
          const color = bar.deltaBrl > 0 ? c.rose : c.accent;
          return (
            <View key={bar.category} style={{ gap: 3 }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                <Text style={{ fontSize: 12, fontWeight: "700", color: c.textPrimary }}>
                  {bar.category}
                </Text>
                <Text
                  style={{
                    fontSize: 12,
                    fontWeight: "800",
                    color: bar.deltaBrl > 0 ? c.rose : c.accentText,
                    fontVariant: ["tabular-nums"],
                  }}
                >
                  {bar.deltaBrl >= 0 ? `+R$ ${bar.deltaBrl.toFixed(0)}` : `-R$ ${Math.abs(bar.deltaBrl).toFixed(0)}`} ({bar.deltaPct >= 0 ? "+" : ""}{bar.deltaPct}%)
                </Text>
              </View>
              <Canvas style={{ width, height: 12 }}>
                <Line p1={vec(halfW, 0)} p2={vec(halfW, 12)} color={c.borderStrong} strokeWidth={1.2} />
                <RoundedRect x={x} y={2} width={barW} height={8} r={4} color={color} />
              </Canvas>
            </View>
          );
        })
      )}

      {data.anomalies.length > 0 && (
        <View style={{ gap: 6, marginTop: 4 }}>
          <Badge
            label={`${lang === "pt" ? "Gastos Fora do Padrão" : "Unusual Spending"} (${data.anomalies.length})`}
            tone="rose"
          />
          {data.anomalies.slice(0, 4).map((a) => (
            <View
              key={a.entryId}
              style={{
                backgroundColor: c.roseSoft,
                borderRadius: RADII.sm,
                padding: 8,
                flexDirection: "row",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <View style={{ flex: 1, paddingRight: 8 }}>
                <Text style={{ fontSize: 12, fontWeight: "700", color: c.textPrimary }} numberOfLines={1}>
                  {a.description}
                </Text>
                <Text style={{ fontSize: 10, color: c.textSecondary }}>{a.reason}</Text>
              </View>
              <Text style={{ fontSize: 12, fontWeight: "800", color: c.rose }}>
                R$ {a.amountBrl.toFixed(0)}
              </Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}
