import React from "react";
import { Text, View } from "react-native";
import type { DataPipelineHealth, DataProvenance } from "../../engines/types";
import { useTheme } from "../../theme/ThemeContext";
import { Badge } from "./Badge";

export interface DataProvenanceBadgeProps {
  health: DataPipelineHealth;
  slaStatus?: DataProvenance["sla_status"];
  compact?: boolean;
}

export function DataProvenanceBadge({
  health,
  slaStatus,
  compact = false,
}: DataProvenanceBadgeProps) {
  const { theme } = useTheme();
  const c = theme.colors;

  const derivedSla =
    slaStatus ??
    (health.status === "healthy"
      ? "FRESH"
      : health.status === "degraded"
      ? "LIVE_FALLBACK"
      : "USER_UPLOADED");

  const tone: "accent" | "amber" | "neutral" =
    derivedSla === "FRESH"
      ? "accent"
      : derivedSla === "LIVE_FALLBACK"
      ? "amber"
      : "neutral";

  const label =
    derivedSla === "FRESH"
      ? "DBT GOLD · FRESH"
      : derivedSla === "LIVE_FALLBACK"
      ? "LIVE FEED"
      : derivedSla === "STALE"
      ? "STALE CACHE"
      : "LOCAL UPLOADED";

  const totalTests = health.tests_passed + health.tests_failed;
  const passRate = totalTests > 0 ? Math.round((health.tests_passed / totalTests) * 100) : 100;

  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        flexWrap: "wrap",
        gap: 6,
      }}
    >
      <Badge label={label} tone={tone} />
      {!compact && (
        <Text
          style={{
            fontSize: 11,
            color: c.textMuted,
            fontVariant: ["tabular-nums"],
          }}
        >
          dbt {health.tests_passed}/{totalTests} · {passRate}% SLA
          {health.assets_synced ? ` · ${health.assets_synced} assets` : ""}
        </Text>
      )}
    </View>
  );
}
