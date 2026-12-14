import { Canvas, RoundedRect } from "@shopify/react-native-skia";
import * as Haptics from "expo-haptics";
import React, { useState } from "react";
import { LayoutChangeEvent, Pressable, Text, View } from "react-native";
import type { SpendingHeatmapData } from "../../engines/dataScience";
import { useTheme } from "../../theme/ThemeContext";
import { RADII } from "../../theme/tokens";
import { MoneyText } from "../ui/MoneyText";

export function SpendHeatmapSkia({
  data,
  lang = "pt",
}: {
  data: SpendingHeatmapData;
  lang?: "en" | "pt";
}) {
  const { theme } = useTheme();
  const c = theme.colors;
  const [width, setWidth] = useState(320);
  const [selectedIso, setSelectedIso] = useState<string | null>(null);

  const handleLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (w > 40) setWidth(w);
  };

  const cols = 7;
  const rows = 5;
  const gap = 6;
  const cellSize = Math.max(24, Math.floor((width - gap * (cols - 1)) / cols));
  const canvasHeight = rows * cellSize + (rows - 1) * gap;

  const colorForCell = (intensity: 0 | 1 | 2 | 3 | 4, anomaly: boolean) => {
    if (anomaly) return c.rose;
    if (intensity === 0) return c.orbTrack;
    if (intensity === 1) return c.accentSoft;
    if (intensity === 2) return c.cyan;
    if (intensity === 3) return c.amber;
    return c.accent;
  };

  const selectedCell =
    data.cells.find((x) => x.dateIso === selectedIso) ??
    [...data.cells].reverse().find((x) => x.totalBrl > 0) ??
    null;

  return (
    <View style={{ gap: 10 }}>
      <View onLayout={handleLayout} style={{ width: "100%", height: canvasHeight }}>
        <Canvas style={{ width, height: canvasHeight }}>
          {data.cells.slice(0, 35).map((cell, idx) => {
            const col = idx % cols;
            const row = Math.floor(idx / cols);
            const x = col * (cellSize + gap);
            const y = row * (cellSize + gap);
            return (
              <RoundedRect
                key={cell.dateIso}
                x={x}
                y={y}
                width={cellSize}
                height={cellSize}
                r={7}
                color={colorForCell(cell.intensity, cell.isAnomalyDay)}
              />
            );
          })}
        </Canvas>
        {/* Transparent aligned touch targets over Skia cells */}
        <View
          style={{
            position: "absolute",
            inset: 0,
            flexDirection: "row",
            flexWrap: "wrap",
            gap,
          }}
        >
          {data.cells.slice(0, 35).map((cell) => (
            <Pressable
              key={cell.dateIso}
              onPress={() => {
                void Haptics.selectionAsync();
                setSelectedIso(cell.dateIso);
              }}
              style={{
                width: cellSize,
                height: cellSize,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Text
                style={{
                  fontSize: 9,
                  fontWeight: selectedIso === cell.dateIso ? "900" : "600",
                  color: cell.intensity >= 3 || cell.isAnomalyDay ? "#05090C" : c.textMuted,
                }}
              >
                {cell.dayLabel}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>

      <View style={{ flexDirection: "row", justifyContent: "space-between", flexWrap: "wrap", gap: 6 }}>
        <Text style={{ fontSize: 11, color: c.textMuted }}>
          {lang === "pt" ? "Dias zerados" : "Zero-spend"}: {data.zeroSpendDays}/35d
        </Text>
        <Text style={{ fontSize: 11, color: c.textMuted }}>
          {lang === "pt" ? "Média fds" : "Weekend avg"}: R$ {data.weekendAvgBrl.toFixed(0)} vs R$ {data.weekdayAvgBrl.toFixed(0)}
        </Text>
      </View>

      {selectedCell && (
        <View
          style={{
            backgroundColor: c.bgElevated,
            borderRadius: RADII.md,
            padding: 10,
            gap: 4,
            borderWidth: 1,
            borderColor: selectedCell.isAnomalyDay ? c.rose : c.borderSubtle,
          }}
        >
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <Text style={{ fontSize: 12, fontWeight: "700", color: c.textPrimary }}>
              {selectedCell.dateIso} · {selectedCell.entryCount} {lang === "pt" ? "itens" : "items"}
            </Text>
            <MoneyText value={selectedCell.totalBrl} style={{ fontSize: 13, fontWeight: "800" }} />
          </View>
          {selectedCell.entries.slice(0, 3).map((e) => (
            <Text key={e.id} style={{ fontSize: 11, color: c.textMuted }} numberOfLines={1}>
              • {e.description}: R$ {e.amount_brl.toFixed(2)} ({e.category})
            </Text>
          ))}
        </View>
      )}
    </View>
  );
}
