export interface SecureKeyValueBackend {
  getItemAsync(key: string): Promise<string | null>;
  setItemAsync(key: string, value: string): Promise<void>;
  deleteItemAsync(key: string): Promise<void>;
}

const CHUNK_SIZE = 1800;

function sanitizeKey(raw: string): string {
  return raw.replace(/[^A-Za-z0-9._-]/g, "_");
}

/**
 * Wraps expo-secure-store with deterministic 1,800-byte chunking so large
 * Supabase Apple/Google JWT sessions never exceed the OS 2,048-byte limit.
 */
export function createChunkedSecureStorage(backend: SecureKeyValueBackend) {
  return {
    async getItem(rawKey: string): Promise<string | null> {
      const key = sanitizeKey(rawKey);
      const countRaw = await backend.getItemAsync(`${key}.chunks`);
      if (!countRaw) {
        return backend.getItemAsync(key);
      }
      const count = Number.parseInt(countRaw, 10);
      if (!Number.isFinite(count) || count <= 0) return null;
      const parts: string[] = [];
      for (let i = 0; i < count; i += 1) {
        const part = await backend.getItemAsync(`${key}.chunk.${i}`);
        if (part === null) return null;
        parts.push(part);
      }
      return parts.join("");
    },

    async setItem(rawKey: string, value: string): Promise<void> {
      const key = sanitizeKey(rawKey);
      await this.removeItem(rawKey);
      if (value.length <= CHUNK_SIZE) {
        await backend.setItemAsync(key, value);
        return;
      }
      const chunks: string[] = [];
      for (let i = 0; i < value.length; i += CHUNK_SIZE) {
        chunks.push(value.slice(i, i + CHUNK_SIZE));
      }
      await Promise.all(
        chunks.map((chunk, idx) => backend.setItemAsync(`${key}.chunk.${idx}`, chunk))
      );
      await backend.setItemAsync(`${key}.chunks`, String(chunks.length));
    },

    async removeItem(rawKey: string): Promise<void> {
      const key = sanitizeKey(rawKey);
      const countRaw = await backend.getItemAsync(`${key}.chunks`);
      if (countRaw) {
        const count = Number.parseInt(countRaw, 10);
        if (Number.isFinite(count) && count > 0) {
          await Promise.all(
            Array.from({ length: count }, (_, i) => backend.deleteItemAsync(`${key}.chunk.${i}`))
          );
        }
        await backend.deleteItemAsync(`${key}.chunks`);
      }
      await backend.deleteItemAsync(key);
    },
  };
}
