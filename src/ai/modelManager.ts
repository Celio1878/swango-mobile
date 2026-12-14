import { Directory, DownloadTask, File, Paths } from "expo-file-system";
import type { InstalledAiModelRecord } from "../engines/types";
import type { LocalSwanGoVault } from "../storage/localVault";
import { AI_MODEL_CATALOG, findArtifactByFilenameOrSha, type AiCatalogArtifact } from "./modelCatalog";
import { computeFileSha256Streaming } from "./streamingSha256";

const MODELS_DIR_NAME = "swango-models";

export interface AiDownloadState {
  activeArtifactId: string | null;
  currentFilename: string | null;
  phase: "idle" | "downloading" | "verifying" | "error";
  bytesWritten: number;
  bytesTotal: number;
  errorMessage: string | null;
}

export const INITIAL_AI_DOWNLOAD_STATE: AiDownloadState = {
  activeArtifactId: null,
  currentFilename: null,
  phase: "idle",
  bytesWritten: 0,
  bytesTotal: 0,
  errorMessage: null,
};

export function getAiModelsDirectory(): Directory {
  const dir = new Directory(Paths.document, MODELS_DIR_NAME);
  if (!dir.exists) {
    dir.create({ intermediates: true, idempotent: true });
  }
  return dir;
}

export class SwanGoAiModelManager {
  private readonly vault: LocalSwanGoVault;
  private activeTask: DownloadTask | null = null;
  private cancelled = false;
  private beforeUnloadHook: (() => Promise<void>) | null = null;

  constructor(vault: LocalSwanGoVault) {
    this.vault = vault;
  }

  registerBeforeUnload(hook: () => Promise<void>) {
    this.beforeUnloadHook = hook;
  }

  listInstalled(): InstalledAiModelRecord[] {
    const rows = this.vault.listInstalledAiModels();
    const valid: InstalledAiModelRecord[] = [];
    for (const r of rows) {
      try {
        const f = new File(r.file_uri);
        if (f.exists) {
          valid.push(r);
        } else {
          this.vault.removeInstalledAiModel(r.id);
        }
      } catch {
        this.vault.removeInstalledAiModel(r.id);
      }
    }
    return valid;
  }

  private async downloadSingleSpec(
    spec: AiCatalogArtifact,
    onProgress: (state: AiDownloadState) => void
  ): Promise<InstalledAiModelRecord | null> {
    const dir = getAiModelsDirectory();
    const freeBytes = Paths.availableDiskSpace ?? 0;
    if (freeBytes > 0 && freeBytes < spec.sizeBytes + 150 * 1024 * 1024) {
      throw new Error(`Insufficient storage space for ${spec.filename}.`);
    }

    const destFile = new File(dir, spec.filename);
    if (destFile.exists) {
      onProgress({
        activeArtifactId: spec.id,
        currentFilename: spec.filename,
        phase: "verifying",
        bytesWritten: spec.sizeBytes,
        bytesTotal: spec.sizeBytes,
        errorMessage: null,
      });
      const existingSha = await computeFileSha256Streaming(destFile);
      if (existingSha === spec.sha256.toLowerCase()) {
        const record: InstalledAiModelRecord = {
          id: spec.id,
          kind: spec.kind,
          label: spec.label,
          filename: spec.filename,
          file_uri: destFile.uri,
          size_bytes: spec.sizeBytes,
          sha256: existingSha,
          installed_at: new Date().toISOString(),
        };
        this.vault.upsertInstalledAiModel(record);
        return record;
      }
      destFile.delete();
    }

    const partFile = new File(dir, `${spec.filename}.part`);
    if (partFile.exists) partFile.delete();

    const task = new DownloadTask(spec.url, partFile, {
      onProgress: (ev) => {
        onProgress({
          activeArtifactId: spec.id,
          currentFilename: spec.filename,
          phase: "downloading",
          bytesWritten: ev.bytesWritten,
          bytesTotal: ev.totalBytes > 0 ? ev.totalBytes : spec.sizeBytes,
          errorMessage: null,
        });
      },
    });
    this.activeTask = task;

    let downloaded: File | null = null;
    try {
      downloaded = await task.downloadAsync();
    } finally {
      if (this.activeTask === task) this.activeTask = null;
      try {
        task.release();
      } catch {
        // ignore cleanup failure
      }
    }

    if (!downloaded || this.cancelled) {
      if (partFile.exists) partFile.delete();
      return null;
    }

    onProgress({
      activeArtifactId: spec.id,
      currentFilename: spec.filename,
      phase: "verifying",
      bytesWritten: spec.sizeBytes,
      bytesTotal: spec.sizeBytes,
      errorMessage: null,
    });
    await new Promise((r) => setTimeout(r, 0));

    const actualSha = await computeFileSha256Streaming(downloaded);
    if (actualSha.toLowerCase() !== spec.sha256.toLowerCase()) {
      if (downloaded.exists) downloaded.delete();
      throw new Error(`SHA-256 mismatch on ${spec.filename}.`);
    }

    if (destFile.exists) destFile.delete();
    await downloaded.move(destFile, { overwrite: true });

    const record: InstalledAiModelRecord = {
      id: spec.id,
      kind: spec.kind,
      label: spec.label,
      filename: spec.filename,
      file_uri: destFile.uri,
      size_bytes: spec.sizeBytes,
      sha256: actualSha,
      installed_at: new Date().toISOString(),
    };
    this.vault.upsertInstalledAiModel(record);
    return record;
  }

  async downloadCatalogModel(
    modelId: string,
    onProgress: (state: AiDownloadState) => void
  ): Promise<InstalledAiModelRecord[]> {
    const primary = AI_MODEL_CATALOG[modelId];
    if (!primary) throw new Error(`Unknown model artifact: ${modelId}`);
    this.cancelled = false;

    const specs: AiCatalogArtifact[] = [primary];
    if (primary.pairedMmprojId && AI_MODEL_CATALOG[primary.pairedMmprojId]) {
      specs.push(AI_MODEL_CATALOG[primary.pairedMmprojId]);
    }

    const installed: InstalledAiModelRecord[] = [];
    try {
      for (const spec of specs) {
        if (this.cancelled) break;
        const rec = await this.downloadSingleSpec(spec, onProgress);
        if (rec) installed.push(rec);
      }
      onProgress(INITIAL_AI_DOWNLOAD_STATE);
      return installed;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      onProgress({
        ...INITIAL_AI_DOWNLOAD_STATE,
        phase: "error",
        errorMessage: msg,
      });
      throw err;
    }
  }

  async cancelDownload(): Promise<void> {
    this.cancelled = true;
    if (!this.activeTask) return;
    try {
      this.activeTask.cancel();
    } catch {
      // ignore cancellation race
    }
    this.activeTask = null;
  }

  async importLocalModel(
    sourceUri: string,
    filename: string,
    onProgress: (state: AiDownloadState) => void
  ): Promise<InstalledAiModelRecord> {
    const cleanName = filename.trim().split("/").pop() || "custom-model.gguf";
    if (!cleanName.toLowerCase().endsWith(".gguf")) {
      throw new Error("Only .gguf model files can be imported.");
    }
    const dir = getAiModelsDirectory();
    const destFile = new File(dir, cleanName);
    const srcFile = new File(sourceUri);

    onProgress({
      activeArtifactId: cleanName,
      currentFilename: cleanName,
      phase: "verifying",
      bytesWritten: 0,
      bytesTotal: srcFile.size ?? 0,
      errorMessage: null,
    });

    if (destFile.exists) destFile.delete();
    await srcFile.copy(destFile);
    const actualSha = await computeFileSha256Streaming(destFile);
    const known = findArtifactByFilenameOrSha(cleanName, actualSha);
    if (known && known.sha256.toLowerCase() !== actualSha.toLowerCase()) {
      if (destFile.exists) destFile.delete();
      throw new Error(`SHA-256 mismatch for known catalog file ${known.filename}.`);
    }

    const lower = cleanName.toLowerCase();
    const inferredKind = known
      ? known.kind
      : lower.includes("mmproj")
        ? "mmproj"
        : lower.includes("vlm") || lower.includes("vision")
          ? "vision"
          : "llm";

    const record: InstalledAiModelRecord = {
      id: known?.id ?? `custom-${actualSha.slice(0, 12)}`,
      kind: inferredKind,
      label: known?.label ?? `Local GGUF (${cleanName})`,
      filename: cleanName,
      file_uri: destFile.uri,
      size_bytes: destFile.size ?? known?.sizeBytes ?? 0,
      sha256: actualSha,
      installed_at: new Date().toISOString(),
    };
    this.vault.upsertInstalledAiModel(record);
    onProgress(INITIAL_AI_DOWNLOAD_STATE);
    return record;
  }

  async deleteModel(id: string): Promise<void> {
    if (this.beforeUnloadHook) {
      await this.beforeUnloadHook();
    }
    const existing = this.vault.listInstalledAiModels().find((m) => m.id === id);
    if (existing) {
      try {
        const f = new File(existing.file_uri);
        if (f.exists) f.delete();
      } catch {
        // ignore missing file
      }
    }
    this.vault.removeInstalledAiModel(id);
  }
}
