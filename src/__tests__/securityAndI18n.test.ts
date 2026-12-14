import { describe, expect, test } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import { en } from "../i18n/en";
import { pt } from "../i18n/pt";
import { formatBrl } from "../lib/formatters";
import { computeTabBarMetrics } from "../lib/uiLayout";
import { createChunkedSecureStorage } from "../storage/chunkedSecureStore";

function collectSourceFiles(dir: string): string[] {
  const out: string[] = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "__tests__") continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...collectSourceFiles(full));
    } else if (/\.(ts|tsx|js|jsx|json)$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

describe("security, chunked SecureStore, zero-PII guard, layout & i18n parity", () => {
  test("chunked SecureStore safely splits and reassembles >2048 byte JWT payloads", async () => {
    const backing = new Map<string, string>();
    const storage = createChunkedSecureStorage({
      async getItemAsync(k) {
        return backing.get(k) ?? null;
      },
      async setItemAsync(k, v) {
        backing.set(k, v);
      },
      async deleteItemAsync(k) {
        backing.delete(k);
      },
    });

    const largeJwt = "eyJhbGciOiJIUzI1NiJ9." + "A".repeat(4800) + ".sig";
    await storage.setItem("sb-session", largeJwt);
    expect(backing.get("sb-session.chunks")).toBe("3");
    const restored = await storage.getItem("sb-session");
    expect(restored).toBe(largeJwt);

    await storage.removeItem("sb-session");
    expect(await storage.getItem("sb-session")).toBeNull();
  });

  test("zero-cloud & zero-PII guard: src/ and app/ contain no personal emails, phones, Supabase, or RevenueCat", () => {
    const root = path.resolve(import.meta.dir, "../..");
    const files = [
      ...collectSourceFiles(path.join(root, "src")),
      ...collectSourceFiles(path.join(root, "app")),
    ];
    for (const file of files) {
      if (file.endsWith("securityAndI18n.test.ts")) continue;
      const content = fs.readFileSync(file, "utf8");
      expect(content).not.toMatch(/@(?:gmail|hotmail|icloud|outlook|yahoo|proton)\./i);
      expect(content).not.toMatch(/\+55\s*31/);
      expect(content).not.toMatch(/\.supabase\.co/i);
      expect(content).not.toContain("@supabase/supabase-js");
      expect(content).not.toContain("react-native-purchases");
    }
  });

  test("formatBrl masks currency cleanly when Privacy Veil is active", () => {
    expect(formatBrl(1234.5, false)).toBe("R$ 1.234,50");
    expect(formatBrl(1234.5, true)).toBe("R$ •••••");
  });

  test("computeTabBarMetrics reserves adequate safe height and 52x30 icon container", () => {
    const m = computeTabBarMetrics(16);
    expect(m.iconWidth).toBe(52);
    expect(m.iconHeight).toBe(30);
    expect(m.tabBarHeight).toBeGreaterThanOrEqual(70);
  });

  test("en and pt i18n dictionaries maintain 100% key parity", () => {
    expect(Object.keys(en)).toEqual(Object.keys(pt));
    for (const section of Object.keys(en) as Array<keyof typeof en>) {
      expect(Object.keys(en[section])).toEqual(Object.keys(pt[section]));
    }
  });
});
