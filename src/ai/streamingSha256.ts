import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex } from "@noble/hashes/utils.js";
import type { File, FileMode } from "expo-file-system";

const DEFAULT_CHUNK_BYTES = 1024 * 1024;
const READ_ONLY_MODE = "r" as FileMode;

function yieldToEventLoop(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

export async function computeFileSha256Streaming(
  file: File,
  chunkBytes = DEFAULT_CHUNK_BYTES,
  onProgress?: (bytesHashed: number, totalBytes: number) => void
): Promise<string> {
  const totalBytes = typeof file.size === "number" && file.size > 0 ? file.size : 0;

  if (typeof (file as { digest?: unknown }).digest === "function") {
    try {
      const nativeDigest = await file.digest("SHA-256");
      if (nativeDigest && /^[a-f0-9]{64}$/i.test(nativeDigest)) {
        if (totalBytes > 0) onProgress?.(totalBytes, totalBytes);
        return nativeDigest.toLowerCase();
      }
    } catch {
      // fallback to streaming chunks
    }
  }

  const handle = file.open(READ_ONLY_MODE);
  const hasher = sha256.create();
  let bytesHashed = 0;
  try {
    const knownSize = handle.size ?? totalBytes;
    while (true) {
      const chunk = await handle.readBytes(chunkBytes);
      if (!chunk || chunk.byteLength === 0) break;
      hasher.update(chunk);
      bytesHashed += chunk.byteLength;
      onProgress?.(bytesHashed, knownSize);
      if (knownSize > 0 && bytesHashed >= knownSize) break;
      await yieldToEventLoop();
    }
    return bytesToHex(hasher.digest());
  } finally {
    handle.close();
  }
}
