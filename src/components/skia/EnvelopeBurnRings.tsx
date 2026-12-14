import { Canvas, Circle, Group, Line, Path, vec } from "@shopify/react-native-skia";
import React, { useMemo } from "react";
import { Text, View } from "react-native";
import type { EnvelopeEvaluation } from "../../engines/types";
import { useTheme } from "../../theme/ThemeContext";
import { MoneyText } from "../ui/MoneyText";
import { buildSvgArcPath } from "./skiaPath";

function MiniBurnRing({
  spentPct,
  elapsedPct,
  color,
}: {
  spentPct: number;
  elapsedPct: number;
  color: string;
}) {
  const { theme } = useTheme();
  const c = theme.colors;
  const size = 56;
  const center = size / 2;
  const radius = 21;

  const arc = useMemo(
    () => buildSvgArcPath(center, center, radius, spentPct / 100),
    [center, radius, spentPct]
  );

  const tickAngle = ((-90 + (Math.min(100, elapsedPct) / 100) * 360) * Math.PI) / 180;
  const tx1 = center + (radius - 5) * Math.cos(tickAngle);
  const ty1 = center + (radius - 5) * Math.sin(tickAngle);
  const tx2 = center + (radius + 5) * Math.cos(tickAngle);
  const ty2 = center + (radius + 5) * Math.sin(tickAngle);

  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <Canvas style={{ width: size, height: size }}>
        <Group style="stroke" strokeCap="round">
          <Circle cx={center} cy={center} r={radius} color={c.orbTrack} strokeWidth={6} />
          <Path path={arc} color={color} strokeWidth={6} />
          <Line p1={vec(tx1, ty1)} p2={vec(tx2, ty2)} color={c.textPrimary} strokeWidth={2} />
        </Group>
      </Canvas>
      <Text
        style={{
          position: "absolute",
          fontSize: 10,
          fontWeight: "800",
          color: c.textPrimary,
          fontVariant: ["tabular-nums"],
        }}
      >
        {Math.round(spentPct)}%
      </Text>
    </View>
  );
}

export function EnvelopeBurnRings({ evaluations }: { evaluations: EnvelopeEvaluation[] }) {
  const { theme } = useTheme();
  const c = theme.colors;

  if (evaluations.length === 0) return null;

  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
      {evaluations.map((ev) => {
        const ringColor =
          ev.status === "OVER_BUDGET"
            ? c.rose
            : ev.status === "WATCH"
              ? c.amber
              : ev.envelope.color_hex || c.accent;

        return (
          <View
            key={ev.envelope.id}
            style={{
              minWidth: 145,
              flexGrow: 1,
              backgroundColor: c.bgElevated,
              borderColor: c.borderSubtle,
              borderWidth: 1,
              borderRadius: 14,
              padding: 10,
              flexDirection: "row",
              alignItems: "center",
              gap: 10,
            }}
          >
            <MiniBurnRing
              spentPct={ev.spent_pct}
              elapsedPct={ev.month_elapsed_pct}
              color={ringColor}
            />
            <View style={{ flex: 1 }}>
              <Text numberOfLines={1} style={{ fontSize: 12, fontWeight: "700", color: c.textPrimary }}>
                {ev.envelope.category}
              </Text>
              <MoneyText
                value={ev.spent_brl}
                style={{ fontSize: 12, fontWeight: "800", color: ringColor, marginTop: 2 }}
              />
              <Text style={{ fontSize: 10, color: c.textMuted }}>
                / <MoneyText value={ev.envelope.monthly_limit_brl} style={{ fontSize: 10, color: c.textMuted }} />
              </Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}
