import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js";

export function canonicalJson(data: unknown): string {
  if (Array.isArray(data)) {
    return `[${data.map((item) => canonicalJson(item)).join(",")}]`;
  }
  if (data !== null && typeof data === "object") {
    const entries = Object.entries(data as Record<string, unknown>)
      .filter(([, val]) => val !== undefined)
      .sort(([a], [b]) => a.localeCompare(b));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`).join(",")}}`;
  }
  return JSON.stringify(data);
}

/**
 * Synchronous deterministic SHA-256 hex digest using @noble/hashes (Hermes + Bun safe).
 */
export function sha256Hex(payload: unknown): string {
  const raw = typeof payload === "string" ? payload : canonicalJson(payload);
  return bytesToHex(sha256(utf8ToBytes(raw)));
}

export function computeChainedVoteHash(params: {
  previousHash: string;
  payloadSha256: string;
  actorEmail: string;
  verdict: string;
  rationale: string;
}): string {
  return sha256Hex({
    previous_hash: params.previousHash,
    payload_sha256: params.payloadSha256,
    actor_email: params.actorEmail.trim().toLowerCase(),
    verdict: params.verdict,
    rationale: params.rationale.trim(),
  });
}
