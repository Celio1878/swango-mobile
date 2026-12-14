import { Canvas, Path, RoundedRect } from "@shopify/react-native-skia";
import * as Haptics from "expo-haptics";
import React, { useMemo, useState } from "react";
import { LayoutChangeEvent, Pressable, Text, View } from "react-native";
import type { CashflowSankeyData } from "../../engines/dataScience";
import { useTheme } from "../../theme/ThemeContext";
import { RADII } from "../../theme/tokens";
import { MoneyText } from "../ui/MoneyText";
import { buildSvgCubicRibbonPath } from "./skiaPath";

export function CashflowSankeySkia({ data }: { data: CashflowSankeyData }) {
  const { theme } = useTheme();
  const c = theme.colors;
  const [width, setWidth] = useState(320);
  const [selectedLinkId, setSelectedLinkId] = useState<string | null>(null);

  const handleLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (w > 40) setWidth(w);
  };

  const links = data.links;
  const height = Math.max(150, links.length * 36 + 24);
  const leftX = 12;
  const nodeW = 14;
  const rightX = Math.max(140, width - 26);

  const ribbons = useMemo(() => {
    if (links.length === 0 || data.totalInflowBrl <= 0) return [];
    const usableH = height - 24;
    const totalGap = Math.max(0, (links.length - 1) * 8);
    const allocH = Math.max(40, usableH - totalGap);

    let yCursorLeft = 12;
    let yCursorRight = 12;
    return links.map((lk) => {
      const h = Math.max(10, (lk.amountBrl / Math.max(1, data.totalInflowBrl)) * allocH);
      const path = buildSvgCubicRibbonPath(leftX + nodeW, yCursorLeft, rightX, yCursorRight, h);
      const item = {
        ...lk,
        path,
        rightY: yCursorRight,
        height: h,
      };
      yCursorLeft += h;
      yCursorRight += h + 8;
      return item;
    });
  }, [links, data.totalInflowBrl, height, rightX]);

  const activeLink =
    ribbons.find((r) => r.id === selectedLinkId) ?? ribbons[0] ?? null;

  if (data.totalInflowBrl <= 0 || ribbons.length === 0) {
    return null;
  }

  return (
    <View style={{ gap: 10 }}>
      <View onLayout={handleLayout} style={{ width: "100%", height }}>
        <Canvas style={{ width, height }}>
          <RoundedRect
            x={leftX}
            y={12}
            width={nodeW}
            height={Math.max(24, ribbons.reduce((s, r) => s + r.height, 0))}
            r={5}
            color={c.accent}
          />
          {ribbons.map((rb) => {
            const isActive = !selectedLinkId || selectedLinkId === rb.id;
            return (
              <React.Fragment key={rb.id}>
                <Path
                  path={rb.path}
                  color={isActive ? `${rb.color}70` : `${rb.color}22`}
                />
                <RoundedRect
                  x={rightX}
                  y={rb.rightY}
                  width={nodeW}
                  height={rb.height}
                  r={4}
                  color={rb.color}
                />
              </React.Fragment>
            );
          })}
        </Canvas>
      </View>

      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
        {ribbons.map((rb) => {
          const active = selectedLinkId === rb.id;
          return (
            <Pressable
              key={rb.id}
              onPress={() => {
                void Haptics.selectionAsync();
                setSelectedLinkId(active ? null : rb.id);
              }}
              style={{
                paddingHorizontal: 10,
                paddingVertical: 5,
                borderRadius: RADII.full,
                backgroundColor: active ? c.accentSoft : c.bgElevated,
                borderWidth: 1,
                borderColor: active ? rb.color : c.borderSubtle,
                flexDirection: "row",
                alignItems: "center",
                gap: 6,
              }}
            >
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: rb.color }} />
              <Text style={{ fontSize: 11, fontWeight: "700", color: c.textPrimary }}>
                {rb.label} · {rb.sharePct.toFixed(0)}%
              </Text>
            </Pressable>
          );
        })}
      </View>

      {activeLink && (
        <View
          style={{
            flexDirection: "row",
            justifyContent: "space-between",
            alignItems: "center",
            backgroundColor: c.bgElevated,
            borderRadius: RADII.md,
            paddingHorizontal: 12,
            paddingVertical: 8,
          }}
        >
          <Text style={{ fontSize: 12, fontWeight: "700", color: c.textSecondary }}>
            {activeLink.label} ({activeLink.sharePct.toFixed(1)}%)
          </Text>
          <MoneyText value={activeLink.amountBrl} style={{ fontSize: 13, fontWeight: "800" }} />
        </View>
      )}
    </View>
  );
}
