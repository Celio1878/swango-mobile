import { Buffer } from "buffer";
import { strFromU8, strToU8, unzlibSync, zlibSync } from "fflate";
import { sha256Hex } from "./crypto";
import { exportSwanGoPackage, verifySwanGoPackage } from "./privacyPackages";
import type { PrivacyMode, ReviewerVerdict, SharedSnapshot, SwanGoPackageV1 } from "./types";

function bytesToBase64Url(bytes: Uint8Array): string {
  return Buffer.from(bytes)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function base64UrlToBytes(b64url: string): Uint8Array {
  const norm = b64url.replace(/-/g, "+").replace(/_/g, "/");
  const pad = "=".repeat((4 - (norm.length % 4)) % 4);
  return new Uint8Array(Buffer.from(norm + pad, "base64"));
}

/**
 * Encode a privacy-masked SwanGoPackageV1 into a stateless `#v1=` deflate+base64url fragment
 * 100% wire-compatible with SwanGo Web (`/swango/share#v1=...`) and SwanGo Desktop.
 */
export function encodeStatelessShareFragment(params: {
  workspaceName: string;
  privacyMode: PrivacyMode;
  payload: Record<string, unknown>;
}): { fragment: string; pkg: SwanGoPackageV1; shareUrl: string } {
  const pkg = exportSwanGoPackage(params);
  const rawBytes = strToU8(JSON.stringify(pkg));
  const compressed = zlibSync(rawBytes, { level: 6 });
  const fragment = `v1=${bytesToBase64Url(compressed)}`;
  return {
    fragment,
    pkg,
    shareUrl: `https://aldeon.app/swango/share#${fragment}`,
  };
}

/**
 * Decode and cryptographically verify a `#v1=...` (deflate) or `#j1=...` (UTF-8) share link/fragment offline.
 */
export function decodeStatelessShareFragment(rawInput: string): {
  valid: boolean;
  pkg: SwanGoPackageV1 | null;
  snapshot: SharedSnapshot | null;
  error?: string;
} {
  let clean = (rawInput || "").trim();
  const hashIdx = clean.indexOf("#");
  if (hashIdx >= 0) {
    clean = clean.slice(hashIdx + 1);
  }
  clean = clean.replace(/^#/, "");
  if (!clean) return { valid: false, pkg: null, snapshot: null, error: "Empty share fragment." };

  try {
    let jsonText = "";
    if (clean.startsWith("v1=")) {
      const compressed = base64UrlToBytes(clean.slice(3));
      jsonText = strFromU8(unzlibSync(compressed));
    } else if (clean.startsWith("j1=")) {
      jsonText = strFromU8(base64UrlToBytes(clean.slice(3)));
    } else {
      return { valid: false, pkg: null, snapshot: null, error: "Unsupported share prefix." };
    }

    const pkg = JSON.parse(jsonText) as SwanGoPackageV1;
    const check = verifySwanGoPackage(pkg);
    const payload = pkg.payload ?? {};
    const snapshot: SharedSnapshot = {
      token: `#${clean}`,
      workspace_name: pkg.workspace_name,
      structure_type:
        typeof payload.structure_type === "string"
          ? (payload.structure_type as SharedSnapshot["structure_type"])
          : "executive_summary",
      privacy_mode: pkg.privacy_mode,
      expires_at:
        typeof payload.expires_at === "string"
          ? payload.expires_at
          : new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString(),
      payload_sha256: pkg.payload_sha256,
      frozen_payload: payload,
      allow_reviewer_feedback: payload.allow_reviewer_feedback !== false,
      persisted_cloud: false,
      reviews: [],
    };
    return {
      valid: check.valid,
      pkg,
      snapshot,
      error: check.valid ? undefined : "SHA-256 integrity mismatch.",
    };
  } catch {
    return { valid: false, pkg: null, snapshot: null, error: "Corrupted or invalid share fragment." };
  }
}

export function buildSignedCounterReviewPackage(params: {
  snapshot: SharedSnapshot;
  reviewerName: string;
  verdict: ReviewerVerdict;
  comment: string;
}) {
  const now = new Date().toISOString();
  const review = {
    id: `rev-${Date.now()}`,
    reviewer_name: params.reviewerName.trim(),
    verdict: params.verdict,
    comment: params.comment.trim(),
    previous_hash: "GENESIS",
    signature_hash: sha256Hex({
      target_payload_sha256: params.snapshot.payload_sha256,
      reviewer_name: params.reviewerName.trim(),
      verdict: params.verdict,
      comment: params.comment.trim(),
      created_at: now,
    }),
    created_at: now,
  };
  return {
    schema_version: "swango.review.v1",
    target_payload_sha256: params.snapshot.payload_sha256,
    workspace_name: params.snapshot.workspace_name,
    review,
  };
}
