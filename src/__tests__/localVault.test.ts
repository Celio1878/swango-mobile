import { Database } from "bun:sqlite";
import { describe, expect, test } from "bun:test";
import { LocalSwanGoVault } from "../storage/localVault";
import type { SqliteDriver } from "../storage/sqliteTypes";

function createBunSqliteDriver(): SqliteDriver {
  const db = new Database(":memory:");
  return {
    execSync(sql: string) {
      db.exec(sql);
    },
    runSync(sql: string, params: unknown[] = []) {
      db.query(sql).run(...(params as []));
    },
    getAllSync<T>(sql: string, params: unknown[] = []): T[] {
      return db.query(sql).all(...(params as [])) as T[];
    },
    getFirstSync<T>(sql: string, params: unknown[] = []): T | null {
      return (db.query(sql).get(...(params as [])) as T | undefined) ?? null;
    },
    withTransactionSync(fn: () => void) {
      db.transaction(fn)();
    },
  };
}

describe("LocalSwanGoVault SQLite persistence (zero-mock startup)", () => {
  test("initializes completely empty at R$ 0,00 and persists accounts, bills, goals, envelopes, entries & clear", () => {
    const vault = new LocalSwanGoVault(createBunSqliteDriver());
    const empty = vault.loadAll();

    expect(empty.accounts.length).toBe(0);
    expect(empty.entries.length).toBe(0);
    expect(empty.holdings.length).toBe(0);
    expect(empty.meta.liquidReserveManualBrl).toBe(0);

    vault.upsertAccount({
      id: "acc-1",
      name: "Conta",
      account_type: "checking",
      institution: "Nu",
      balance_brl: 3200,
      credit_limit_brl: 0,
      is_liquid_reserve: false,
      has_revolving_debt: false,
      color_hex: "#06B6D4",
      icon_name: "wallet",
      updated_at: "2026-12-06T00:00:00Z",
    });

    vault.upsertBill({
      id: "b1",
      title: "Aluguel",
      category: "Moradia",
      amount_brl: 1800,
      entry_type: "expense",
      cadence: "monthly",
      due_day: 10,
      is_essential: true,
      auto_remind_days: 3,
      last_paid_month: null,
      is_active: true,
      updated_at: "2026-12-06T00:00:00Z",
    });

    vault.upsertGoal({
      id: "g1",
      title: "Reserva",
      target_amount_brl: 12000,
      current_amount_brl: 3000,
      monthly_contribution_brl: 500,
      yield_benchmark: "cdi",
      color_hex: "#10B981",
      icon_name: "flag",
      updated_at: "2026-12-06T00:00:00Z",
    });

    vault.insertCashflowEntry({
      id: "e1",
      account_id: "acc-1",
      entry_type: "income",
      category: "Salário",
      description: "Salário Dezembro",
      amount_brl: 7000,
      is_essential: false,
      competence_month: "2026-12",
      occurred_on: "2026-12-05",
      source_type: "manual",
      verification_status: "verified",
    });

    const loaded = vault.loadAll();
    expect(loaded.accounts.length).toBe(1);
    expect(loaded.bills.length).toBe(1);
    expect(loaded.goals.length).toBe(1);
    expect(loaded.entries.length).toBe(1);

    vault.upsertMerchantPriors([
      {
        token: "padaria",
        category: "Alimentação",
        is_essential: true,
        weight: 3.5,
        updated_at: "2026-12-06T00:00:00Z",
      },
    ]);
    expect(vault.listMerchantPriors().length).toBe(1);

    vault.upsertInstalledAiModel({
      id: "llm-qwen3-1.7b-q8_0",
      kind: "llm",
      label: "Qwen3 1.7B",
      filename: "Qwen3-1.7B-Q8_0.gguf",
      file_uri: "file:///models/Qwen3-1.7B-Q8_0.gguf",
      size_bytes: 1834426016,
      sha256: "061b54daade076b5d3362dac252678d17da8c68f07560be70818cace6590cb1a",
      installed_at: "2026-12-06T00:00:00Z",
    });
    expect(vault.listInstalledAiModels().length).toBe(1);

    vault.appendAiChatMessage({
      id: "m1",
      role: "user",
      content: "Check cashflow",
      provider: "user",
      created_at: "2026-12-06T00:00:00Z",
    });
    expect(vault.listAiChatMessages().length).toBe(1);

    const settings = vault.loadAiSettings();
    vault.saveAiSettings({ ...settings, preferredBackend: "on_device" });
    expect(vault.loadAiSettings().preferredBackend).toBe("on_device");

    vault.clearAllUserData();
    const afterReset = vault.loadAll();
    expect(afterReset.accounts.length).toBe(0);
    expect(afterReset.bills.length).toBe(0);
    expect(afterReset.goals.length).toBe(0);
    expect(afterReset.entries.length).toBe(0);
    expect(vault.listMerchantPriors().length).toBe(0);
    expect(vault.listAiChatMessages().length).toBe(0);
    // Installed GGUF artifact registry survives personal ledger wipes cleanly
    expect(vault.listInstalledAiModels().length).toBe(1);
  });
});
