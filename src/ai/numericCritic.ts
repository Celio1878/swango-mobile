export interface NumericCriticViolation {
  code: "ungrounded_number" | "cvm_res20_violation" | "privacy_veil_leak" | "prompt_leak";
  severity: "error" | "warning";
  detail: string;
}

export interface NumericCriticReport {
  score: number;
  passed: boolean;
  numbersChecked: number;
  ungroundedNumbers: string[];
  violations: NumericCriticViolation[];
}

const BRL_RE = /R\$\s*([-+]?\d{1,3}(?:[.,]\d{3})*(?:[.,]\d{1,2})?|[-+]?\d+(?:[.,]\d{1,2})?)/g;
const PCT_RE = /([-+]?\d+(?:[.,]\d{1,2})?)\s*%/g;
const MULT_RE = /\b(\d+(?:[.,]\d{1,2})?)\s*x\b/gi;
const LEAK_RE = /<think>|<\/think>|<\|im_start\|>|<\|im_end\|>|<\|endoftext\|>/i;

const CVM_FORBIDDEN: RegExp[] = [
  /\b(?:compre\s+agora|venda\s+agora|venda\s+imediatamente|recomendo\s+comprar|recomendo\s+vender|deve\s+comprar|deve\s+vender)\b/i,
  /\b(?:buy\s+now|sell\s+immediately|i\s+recommend\s+buying|i\s+recommend\s+selling|guaranteed\s+return|should\s+buy\s+now)\b/i,
  /\b(?:retorno\s+garantido|lucro\s+garantido|ganho\s+certo)\b/i,
];

const STATUTORY_CONSTANTS = new Set([
  0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 15, 18, 20, 24, 30, 35, 36, 48, 50, 60, 70, 75, 80, 85, 90, 95,
  100, 252, 365, 1000, 6015, 20000, 35000, 0.005,
]);

function parseLocaleFloat(raw: string): number | null {
  let s = raw.trim().replace(/\s+/g, "");
  if (!s) return null;
  if (s.includes(",") && s.includes(".")) {
    s = s.lastIndexOf(",") > s.lastIndexOf(".") ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  } else if (s.includes(",")) {
    const parts = s.split(",");
    s = parts.length === 2 && parts[1]!.length === 3 && parts[0]!.length <= 3 ? s.replace(/,/g, "") : s.replace(",", ".");
  } else if (s.includes(".")) {
    const parts = s.split(".");
    if (parts.length > 2 || (parts.length === 2 && parts[1]!.length === 3 && parts[0]!.length <= 3)) {
      s = s.replace(/\./g, "");
    }
  }
  const n = Number.parseFloat(s);
  return Number.isFinite(n) ? n : null;
}

function collectGroundedNumbers(node: unknown): Set<number> {
  const out = new Set<number>(STATUTORY_CONSTANTS);
  const walk = (item: unknown): void => {
    if (typeof item === "number" && Number.isFinite(item)) {
      out.add(item);
      out.add(Math.abs(item));
      out.add(Number(item.toFixed(1)));
      out.add(Number(item.toFixed(2)));
    } else if (Array.isArray(item)) {
      for (const el of item) walk(el);
    } else if (item && typeof item === "object") {
      for (const val of Object.values(item as Record<string, unknown>)) walk(val);
    } else if (typeof item === "string") {
      for (const re of [BRL_RE, PCT_RE, MULT_RE]) {
        re.lastIndex = 0;
        let m = re.exec(item);
        while (m) {
          const parsed = parseLocaleFloat(m[1] ?? "");
          if (parsed !== null) {
            out.add(parsed);
            out.add(Math.abs(parsed));
          }
          m = re.exec(item);
        }
      }
    }
  };
  walk(node);
  return out;
}

function matchesGrounded(value: number, allowed: Set<number>): boolean {
  for (const ref of allowed) {
    const tol = Math.max(0.06, Math.abs(ref) * 0.015);
    if (Math.abs(value - ref) <= tol || Math.abs(Math.abs(value) - Math.abs(ref)) <= tol) {
      return true;
    }
  }
  return false;
}

export function auditFinancialText(
  text: string,
  groundingPacket: Record<string, unknown>,
  options?: { privacyVeil?: boolean }
): NumericCriticReport {
  const privacyVeil = Boolean(options?.privacyVeil);
  const allowed = collectGroundedNumbers(groundingPacket);
  const violations: NumericCriticViolation[] = [];
  const ungroundedNumbers: string[] = [];
  let numbersChecked = 0;

  if (LEAK_RE.test(text)) {
    violations.push({
      code: "prompt_leak",
      severity: "error",
      detail: "Reasoning or chat template control token leaked into output.",
    });
  }

  for (const pat of CVM_FORBIDDEN) {
    const m = pat.exec(text);
    if (m) {
      violations.push({
        code: "cvm_res20_violation",
        severity: "error",
        detail: `Imperative buy/sell or guaranteed return phrase detected: "${m[0]}".`,
      });
    }
  }

  BRL_RE.lastIndex = 0;
  let brlMatch = BRL_RE.exec(text);
  while (brlMatch) {
    const token = brlMatch[0];
    const parsed = parseLocaleFloat(brlMatch[1] ?? "");
    if (parsed !== null) {
      numbersChecked += 1;
      if (privacyVeil) {
        ungroundedNumbers.push(token);
        violations.push({
          code: "privacy_veil_leak",
          severity: "error",
          detail: `Monetary value "${token}" emitted while Privacy Veil is active.`,
        });
      } else if (!matchesGrounded(parsed, allowed)) {
        ungroundedNumbers.push(token);
        violations.push({
          code: "ungrounded_number",
          severity: "error",
          detail: `Monetary figure "${token}" does not match deterministic grounding data.`,
        });
      }
    }
    brlMatch = BRL_RE.exec(text);
  }

  for (const [re, label] of [
    [PCT_RE, "Percentage"],
    [MULT_RE, "Multiple"],
  ] as const) {
    re.lastIndex = 0;
    let m = re.exec(text);
    while (m) {
      const token = m[0];
      const parsed = parseLocaleFloat(m[1] ?? "");
      if (parsed !== null) {
        numbersChecked += 1;
        if (!matchesGrounded(parsed, allowed)) {
          ungroundedNumbers.push(token);
          violations.push({
            code: "ungrounded_number",
            severity: "error",
            detail: `${label} "${token}" does not match deterministic grounding data.`,
          });
        }
      }
      m = re.exec(text);
    }
  }

  const penalty = violations.reduce((acc, v) => acc + (v.severity === "error" ? 25 : 8), 0);
  const score = Math.max(0, 100 - penalty);
  const passed = !violations.some((v) => v.severity === "error") && score >= 80;
  return { score, passed, numbersChecked, ungroundedNumbers, violations };
}
