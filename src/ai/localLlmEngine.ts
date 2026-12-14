import { initLlama, type LlamaContext, type TokenData } from "llama.rn";
import { Platform } from "react-native";

function toNativePath(fileUri: string): string {
  return fileUri.startsWith("file://") ? fileUri.slice(7) : fileUri;
}

export function stripControlAndThinkingTokens(raw: string): string {
  return raw
    .replace(/<think>[\s\S]*?<\/think>/gi, "")
    .replace(/<think>[\s\S]*$/gi, "")
    .replace(/<\|(?:im_start|im_end|endoftext|eot_id)\|>/gi, "")
    .replace(/^(?:Assistant|Assistente|System|User):\s*/gim, "")
    .trim();
}

export class OnDeviceFinanceLlm {
  private ctx: LlamaContext | null = null;
  private loadedKey: string | null = null;
  private hasVisionLoaded = false;
  private mutex: Promise<void> = Promise.resolve();

  private runSerialized<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.mutex.then(fn, fn);
    this.mutex = run.then(
      () => undefined,
      () => undefined
    );
    return run;
  }

  isLoaded(): boolean {
    return this.ctx !== null;
  }

  async release(): Promise<void> {
    return this.runSerialized(async () => {
      if (this.ctx) {
        try {
          if (this.hasVisionLoaded) {
            await this.ctx.releaseMultimodal();
          }
          await this.ctx.release();
        } catch {
          // safe release guard
        }
        this.ctx = null;
        this.loadedKey = null;
        this.hasVisionLoaded = false;
      }
    });
  }

  private async ensureContext(
    modelUri: string,
    mmprojUri?: string | null
  ): Promise<LlamaContext> {
    const key = `${modelUri}::${mmprojUri || ""}`;
    if (this.ctx && this.loadedKey === key) {
      return this.ctx;
    }

    if (this.ctx) {
      try {
        if (this.hasVisionLoaded) await this.ctx.releaseMultimodal();
        await this.ctx.release();
      } catch {
        // ignore
      }
      this.ctx = null;
      this.loadedKey = null;
      this.hasVisionLoaded = false;
    }

    const ctx = await initLlama({
      model: toNativePath(modelUri),
      n_ctx: mmprojUri ? 2048 : 4096,
      n_batch: 256,
      n_threads: Platform.OS === "android" ? 4 : 6,
      n_gpu_layers: Platform.OS === "ios" ? 99 : 0,
      flash_attn_type: "auto",
      cache_type_k: "q8_0",
      cache_type_v: "q8_0",
      ctx_shift: true,
      use_mmap: true,
      use_mlock: false,
    });

    if (mmprojUri) {
      await ctx.initMultimodal({
        path: toNativePath(mmprojUri),
        use_gpu: Platform.OS === "ios",
        image_min_tokens: 128,
        image_max_tokens: 384,
      });
      this.hasVisionLoaded = true;
    }

    this.ctx = ctx;
    this.loadedKey = key;
    return ctx;
  }

  async completeChat(params: {
    modelUri: string;
    messages: Array<{ role: "system" | "user" | "assistant"; content: string }>;
    onToken?: (visibleText: string) => void;
    maxTokens?: number;
    temperature?: number;
  }): Promise<string> {
    return this.runSerialized(async () => {
      const ctx = await this.ensureContext(params.modelUri, null);
      await ctx.clearCache(false).catch(() => undefined);
      let visible = "";
      const res = await ctx.completion(
        {
          messages: params.messages,
          n_predict: params.maxTokens ?? 360,
          temperature: params.temperature ?? 0.25,
          penalty_repeat: 1.1,
          enable_thinking: false,
          reasoning_format: "none",
          stop: ["<|im_end|>", "<|endoftext|>"],
        },
        (data: TokenData) => {
          const piece = data.content ?? data.token ?? "";
          if (piece) {
            visible = stripControlAndThinkingTokens(`${visible}${piece}`);
            params.onToken?.(visible);
          }
        }
      );

      return stripControlAndThinkingTokens(res.content || res.text || visible);
    });
  }

  /**
   * Native GBNF Grammar-Constrained JSON completion (100% schema-valid JSON on-device,
   * matching PostHub's `response_format: { type: 'json_schema', json_schema: { strict: true, schema } }`).
   */
  async completeJsonSchema(params: {
    modelUri: string;
    messages: Array<{ role: "system" | "user" | "assistant"; content: string }>;
    schema: Record<string, unknown>;
    maxTokens?: number;
    temperature?: number;
  }): Promise<Record<string, unknown> | null> {
    return this.runSerialized(async () => {
      const ctx = await this.ensureContext(params.modelUri, null);
      await ctx.clearCache(false).catch(() => undefined);
      const res = await ctx.completion({
        messages: params.messages,
        n_predict: params.maxTokens ?? 320,
        temperature: params.temperature ?? 0.2,
        penalty_repeat: 1.1,
        enable_thinking: false,
        reasoning_format: "none",
        response_format: {
          type: "json_schema",
          json_schema: { strict: true, schema: params.schema },
        },
      });
      const raw = stripControlAndThinkingTokens(res.content || res.text || "");
      try {
        const parsed = JSON.parse(raw) as unknown;
        return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : null;
      } catch {
        const m = raw.match(/\{[\s\S]*\}/);
        if (!m) return null;
        try {
          return JSON.parse(m[0]) as Record<string, unknown>;
        } catch {
          return null;
        }
      }
    });
  }

  async extractReceiptVision(params: {
    visionModelUri: string;
    mmprojUri: string;
    imageDataUri: string;
    prompt: string;
    schema?: Record<string, unknown>;
  }): Promise<string> {
    return this.runSerialized(async () => {
      const ctx = await this.ensureContext(params.visionModelUri, params.mmprojUri);
      await ctx.clearCache(false).catch(() => undefined);
      const res = await ctx.completion({
        messages: [
          {
            role: "user",
            content: [
              { type: "image_url", image_url: { url: params.imageDataUri } },
              { type: "text", text: params.prompt },
            ],
          },
        ],
        n_predict: 260,
        temperature: 0.1,
        enable_thinking: false,
        reasoning_format: "none",
        ...(params.schema
          ? {
              response_format: {
                type: "json_schema" as const,
                json_schema: { strict: true, schema: params.schema },
              },
            }
          : {}),
      });
      return stripControlAndThinkingTokens(res.content || res.text || "");
    });
  }
}

export const sharedOnDeviceLlm = new OnDeviceFinanceLlm();
