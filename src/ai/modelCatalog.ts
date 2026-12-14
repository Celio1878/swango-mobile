export type AiCatalogArtifactKind = "llm" | "vision" | "mmproj";
export type AiModelTierId = "lite" | "balanced" | "pro" | "ultra" | "vision";

export interface AiCatalogArtifact {
  id: string;
  kind: AiCatalogArtifactKind;
  tier: AiModelTierId;
  label: string;
  descriptionEn: string;
  descriptionPt: string;
  filename: string;
  repoId: string;
  revision: string;
  url: string;
  sha256: string;
  sizeBytes: number;
  minRamGb: number;
  license: "Apache-2.0";
  pairedMmprojId?: string;
}

export const AI_MODEL_CATALOG: Record<string, AiCatalogArtifact> = {
  "llm-qwen2.5-0.5b-q4km": {
    id: "llm-qwen2.5-0.5b-q4km",
    kind: "llm",
    tier: "lite",
    label: "SwanGo Lite AI (Qwen2.5 0.5B)",
    descriptionEn: "Ultra-fast 469 MB financial assistant for entry-level 3–4 GB RAM phones.",
    descriptionPt: "Assistente financeiro ultraleve (469 MB) para celulares de 3–4 GB de RAM.",
    filename: "qwen2.5-0.5b-instruct-q4_k_m.gguf",
    repoId: "Qwen/Qwen2.5-0.5B-Instruct-GGUF",
    revision: "9217f5db79a29953eb74d5343926648285ec7e67",
    url: "https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/9217f5db79a29953eb74d5343926648285ec7e67/qwen2.5-0.5b-instruct-q4_k_m.gguf",
    sha256: "74a4da8c9fdbcd15bd1f6d01d621410d31c6fc00986f5eb687824e7b93d7a9db",
    sizeBytes: 491400032,
    minRamGb: 3,
    license: "Apache-2.0",
  },
  "llm-qwen2.5-1.5b-q4km": {
    id: "llm-qwen2.5-1.5b-q4km",
    kind: "llm",
    tier: "balanced",
    label: "SwanGo Fast AI (Qwen2.5 1.5B)",
    descriptionEn: "Balanced 1.04 GB financial assistant tuned for 5 GB+ phones.",
    descriptionPt: "Assistente financeiro equilibrado (1,04 GB) para celulares com 5 GB+ de RAM.",
    filename: "qwen2.5-1.5b-instruct-q4_k_m.gguf",
    repoId: "Qwen/Qwen2.5-1.5B-Instruct-GGUF",
    revision: "91cad51170dc346986eccefdc2dd33a9da36ead9",
    url: "https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF/resolve/91cad51170dc346986eccefdc2dd33a9da36ead9/qwen2.5-1.5b-instruct-q4_k_m.gguf",
    sha256: "6a1a2eb6d15622bf3c96857206351ba97e1af16c30d7a74ee38970e434e9407e",
    sizeBytes: 1117320736,
    minRamGb: 5,
    license: "Apache-2.0",
  },
  "llm-qwen3-1.7b-q8_0": {
    id: "llm-qwen3-1.7b-q8_0",
    kind: "llm",
    tier: "pro",
    label: "SwanGo Deep AI (Qwen3 1.7B Q8)",
    descriptionEn: "High-precision 1.71 GB bilingual financial analyst for 8 GB+ devices.",
    descriptionPt: "Analista financeiro bilíngue de alta precisão (1,71 GB) para aparelhos com 8 GB+.",
    filename: "Qwen3-1.7B-Q8_0.gguf",
    repoId: "Qwen/Qwen3-1.7B-GGUF",
    revision: "90862c4b9d2787eaed51d12237eafdfe7c5f6077",
    url: "https://huggingface.co/Qwen/Qwen3-1.7B-GGUF/resolve/90862c4b9d2787eaed51d12237eafdfe7c5f6077/Qwen3-1.7B-Q8_0.gguf",
    sha256: "061b54daade076b5d3362dac252678d17da8c68f07560be70818cace6590cb1a",
    sizeBytes: 1834426016,
    minRamGb: 8,
    license: "Apache-2.0",
  },
  "llm-qwen3-4b-q4km": {
    id: "llm-qwen3-4b-q4km",
    kind: "llm",
    tier: "ultra",
    label: "SwanGo Flagship AI (Qwen3 4B)",
    descriptionEn: "Flagship 2.33 GB multi-pass research analyst for 12 GB+ flagship phones.",
    descriptionPt: "Analista flagship (2,33 GB) para dossiês multi-etapa em aparelhos de 12 GB+.",
    filename: "Qwen3-4B-Q4_K_M.gguf",
    repoId: "Qwen/Qwen3-4B-GGUF",
    revision: "bc640142c66e1fdd12af0bd68f40445458f3869b",
    url: "https://huggingface.co/Qwen/Qwen3-4B-GGUF/resolve/bc640142c66e1fdd12af0bd68f40445458f3869b/Qwen3-4B-Q4_K_M.gguf",
    sha256: "7485fe6f11af29433bc51cab58009521f205840f5b4ae3a32fa7f92e8534fdf5",
    sizeBytes: 2497280256,
    minRamGb: 12,
    license: "Apache-2.0",
  },
  "vision-smolvlm2-500m-q8_0": {
    id: "vision-smolvlm2-500m-q8_0",
    kind: "vision",
    tier: "vision",
    label: "SwanGo Vision OCR (SmolVLM2)",
    descriptionEn: "Offline camera reader for receipts and scanned brokerage notes.",
    descriptionPt: "Leitor offline pela câmera para cupons fiscais e notas de corretagem escaneadas.",
    filename: "SmolVLM2-500M-Video-Instruct-Q8_0.gguf",
    repoId: "ggml-org/SmolVLM2-500M-Video-Instruct-GGUF",
    revision: "ccd7aae53bcb1997355c2f094959e72b3642ce17",
    url: "https://huggingface.co/ggml-org/SmolVLM2-500M-Video-Instruct-GGUF/resolve/ccd7aae53bcb1997355c2f094959e72b3642ce17/SmolVLM2-500M-Video-Instruct-Q8_0.gguf",
    sha256: "6f67b8036b2469fcd71728702720c6b51aebd759b78137a8120733b4d66438bc",
    sizeBytes: 436808704,
    minRamGb: 4,
    license: "Apache-2.0",
    pairedMmprojId: "mmproj-smolvlm2-500m-q8_0",
  },
  "mmproj-smolvlm2-500m-q8_0": {
    id: "mmproj-smolvlm2-500m-q8_0",
    kind: "mmproj",
    tier: "vision",
    label: "SmolVLM2 Vision Projector (mmproj Q8_0)",
    descriptionEn: "Required visual encoder companion for SmolVLM2 receipt & note OCR.",
    descriptionPt: "Projetor visual obrigatório para OCR de cupons e notas com SmolVLM2.",
    filename: "mmproj-SmolVLM2-500M-Video-Instruct-Q8_0.gguf",
    repoId: "ggml-org/SmolVLM2-500M-Video-Instruct-GGUF",
    revision: "ccd7aae53bcb1997355c2f094959e72b3642ce17",
    url: "https://huggingface.co/ggml-org/SmolVLM2-500M-Video-Instruct-GGUF/resolve/ccd7aae53bcb1997355c2f094959e72b3642ce17/mmproj-SmolVLM2-500M-Video-Instruct-Q8_0.gguf",
    sha256: "921dc7e259f308e5b027111fa185efcbf33db13f6e35749ddf7f5cdb60ef520b",
    sizeBytes: 108785184,
    minRamGb: 4,
    license: "Apache-2.0",
  },
};

export function listPrimaryCatalogModels(): AiCatalogArtifact[] {
  return [
    AI_MODEL_CATALOG["llm-qwen2.5-0.5b-q4km"]!,
    AI_MODEL_CATALOG["llm-qwen2.5-1.5b-q4km"]!,
    AI_MODEL_CATALOG["llm-qwen3-1.7b-q8_0"]!,
    AI_MODEL_CATALOG["llm-qwen3-4b-q4km"]!,
    AI_MODEL_CATALOG["vision-smolvlm2-500m-q8_0"]!,
  ];
}

export function findArtifactByFilenameOrSha(
  filename: string,
  sha256?: string
): AiCatalogArtifact | null {
  const normSha = sha256?.trim().toLowerCase();
  const baseName = filename.trim().split("/").pop()?.toLowerCase() ?? "";
  for (const spec of Object.values(AI_MODEL_CATALOG)) {
    if (normSha && spec.sha256.toLowerCase() === normSha) return spec;
    if (baseName && spec.filename.toLowerCase() === baseName) return spec;
  }
  return null;
}

export function recommendTierForMemory(totalMemoryBytes: number | null): {
  tier: Exclude<AiModelTierId, "vision">;
  recommendedArtifactId: string;
  recommendedThreads: number;
} {
  if (!totalMemoryBytes || totalMemoryBytes <= 0) {
    return { tier: "lite", recommendedArtifactId: "llm-qwen2.5-0.5b-q4km", recommendedThreads: 4 };
  }
  const gb = totalMemoryBytes / 1024 ** 3;
  if (gb < 4.5) {
    return { tier: "lite", recommendedArtifactId: "llm-qwen2.5-0.5b-q4km", recommendedThreads: 4 };
  }
  if (gb < 7.5) {
    return { tier: "balanced", recommendedArtifactId: "llm-qwen2.5-1.5b-q4km", recommendedThreads: 4 };
  }
  if (gb < 11.5) {
    return { tier: "pro", recommendedArtifactId: "llm-qwen3-1.7b-q8_0", recommendedThreads: 6 };
  }
  return { tier: "ultra", recommendedArtifactId: "llm-qwen3-4b-q4km", recommendedThreads: 6 };
}

export function formatBytesCompact(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 MB";
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
  return `${Math.round(bytes / 1024 ** 2)} MB`;
}
