import { sha256Hex } from "./crypto";
import type { PrivacyMode, SwanGoPackageV1 } from "./types";

function maskRecursive(value: unknown, privacyMode: PrivacyMode): unknown {
  if (privacyMode === "full_brl") return value;
  if (Array.isArray(value)) {
    return value.map((item) => maskRecursive(item, privacyMode));
  }
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      const lower = key.toLowerCase();
      const isMoneyKey =
        lower.endsWith("_brl") ||
        lower.includes("amount") ||
        lower.includes("income") ||
        lower.includes("reserve") ||
        lower.includes("expense") ||
        lower.includes("surplus") ||
        lower.includes("avg_cost");

      if (privacyMode === "scores_only") {
        if (
          lower.includes("ticker") ||
          lower.includes("score") ||
          lower.includes("verdict") ||
          lower.includes("status") ||
          lower.includes("allocation_pct") ||
          lower.includes("headline")
        ) {
          out[key] = maskRecursive(val, privacyMode);
        } else if (isMoneyKey) {
          out[key] = "[SCORES_ONLY_MASKED]";
        } else {
          out[key] = maskRecursive(val, privacyMode);
        }
      } else if (privacyMode === "percentage_masked") {
        out[key] =
          isMoneyKey && typeof val === "number" ? "[MASKED_BRL]" : maskRecursive(val, privacyMode);
      }
    }
    return out;
  }
  return value;
}

export function applyPrivacyMask<T extends Record<string, unknown>>(
  payload: T,
  privacyMode: PrivacyMode
): Record<string, unknown> {
  return maskRecursive(payload, privacyMode) as Record<string, unknown>;
}

export function exportSwanGoPackage(params: {
  workspaceName: string;
  privacyMode: PrivacyMode;
  payload: Record<string, unknown>;
}): SwanGoPackageV1 {
  const masked = applyPrivacyMask(params.payload, params.privacyMode);
  const checksum = sha256Hex(masked);
  return {
    schema_version: "swango.v1",
    exported_at: new Date().toISOString(),
    workspace_name: params.workspaceName,
    privacy_mode: params.privacyMode,
    payload_sha256: checksum,
    payload: masked,
  };
}

export function verifySwanGoPackage(pkg: SwanGoPackageV1): {
  valid: boolean;
  expectedSha256: string;
  actualSha256: string;
} {
  const actual = sha256Hex(pkg.payload);
  return {
    valid:
      (pkg.schema_version === "swango.v1" || pkg.schema_version === "swangle.v1") &&
      actual === pkg.payload_sha256,
    expectedSha256: pkg.payload_sha256,
    actualSha256: actual,
  };
}
