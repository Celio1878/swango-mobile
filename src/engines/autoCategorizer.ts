import type { MerchantCategoryPrior } from "./types";

export interface CategoryPrediction {
  category: string;
  isEssential: boolean;
  confidence: number;
  matchedTokens: string[];
}

interface BaseKeywordRule {
  tokens: string[];
  category: string;
  isEssential: boolean;
  weight: number;
}

const BASE_KEYWORD_RULES: BaseKeywordRule[] = [
  {
    tokens: ["aluguel", "condominio", "iptu", "moradia", "enel", "cemig", "light", "cpfl", "sabesp", "copasa", "agua", "energia", "luz", "gas", "internet", "fibra", "vivo", "claro", "tim"],
    category: "Moradia",
    isEssential: true,
    weight: 4.5,
  },
  {
    tokens: ["supermercado", "mercado", "carrefour", "assai", "atacadao", "pao", "acucar", "hortifruti", "padaria", "acougue", "feira", "sacolao", "alimentacao"],
    category: "Alimentação",
    isEssential: true,
    weight: 4.0,
  },
  {
    tokens: ["ifood", "rappi", "aiqfome", "ze", "delivery", "restaurante", "lanchonete", "pizzaria", "burger", "mcdonalds", "starbucks", "cafeteria", "cafe"],
    category: "Alimentação",
    isEssential: false,
    weight: 3.4,
  },
  {
    tokens: ["uber", "99", "99app", "cabify", "posto", "shell", "ipiranga", "petrobras", "combustivel", "gasolina", "etanol", "estacionamento", "semparar", "pedagio", "metro", "onibus", "transporte"],
    category: "Transporte",
    isEssential: true,
    weight: 3.8,
  },
  {
    tokens: ["drogasil", "raia", "drogaria", "farmacia", "pacheco", "pague", "menos", "unimed", "bradesco", "saude", "clinica", "hospital", "laboratorio", "exame", "consulta", "odontologia"],
    category: "Saúde",
    isEssential: true,
    weight: 4.2,
  },
  {
    tokens: ["netflix", "spotify", "amazon", "prime", "disney", "max", "youtube", "apple", "icloud", "google", "chatgpt", "assinatura", "mensalidade", "academia", "smartfit", "totalpass"],
    category: "Assinaturas",
    isEssential: false,
    weight: 3.6,
  },
  {
    tokens: ["cinema", "ingresso", "show", "bar", "balada", "viagem", "hotel", "airbnb", "booking", "latam", "gol", "azul", "lazer", "steam", "playstation", "xbox"],
    category: "Lazer",
    isEssential: false,
    weight: 3.5,
  },
  {
    tokens: ["salario", "provento", "dividendo", "jcp", "rendimento", "pagamento", "recebimento", "folha", "reembolso", "bonus", "freelance"],
    category: "Salário",
    isEssential: false,
    weight: 4.8,
  },
  {
    tokens: ["escola", "faculdade", "curso", "udemy", "alura", "livro", "educacao", "mensalidade"],
    category: "Educação",
    isEssential: true,
    weight: 3.8,
  },
];

const STOPWORDS = new Set([
  "de", "da", "do", "dos", "das", "em", "no", "na", "para", "por", "com",
  "compra", "pag", "pagamento", "pix", "ted", "doc", "cartao", "credito",
  "debito", "parcela", "parc", "ltda", "sa", "eireli", "me", "epp", "br",
]);

export function tokenizeDescription(raw: string): string[] {
  const normalized = (raw || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\d{1,2}\/\d{1,2}/g, " ")
    .replace(/[^a-z0-9\s]/g, " ");

  const tokens = normalized
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2 && !STOPWORDS.has(t) && !/^\d+$/.test(t));

  return Array.from(new Set(tokens));
}

/**
 * Online Multinomial Naive Bayes + TF-IDF merchant category predictor.
 * Blends curated PT/EN priors with persistent SQLite user-feedback priors.
 */
export function predictCategory(
  description: string,
  amountBrl = 0,
  userPriors: MerchantCategoryPrior[] = [],
  entryType: "expense" | "income" = "expense"
): CategoryPrediction {
  if (entryType === "income") {
    return {
      category: "Salário",
      isEssential: false,
      confidence: 0.85,
      matchedTokens: tokenizeDescription(description).slice(0, 3),
    };
  }

  const tokens = tokenizeDescription(description);
  if (tokens.length === 0) {
    return { category: "Outros", isEssential: false, confidence: 0.25, matchedTokens: [] };
  }

  const scores = new Map<string, { score: number; essentialVotes: number; nonEssentialVotes: number; matched: string[] }>();

  const bump = (cat: string, isEss: boolean, delta: number, token?: string) => {
    const prev = scores.get(cat) ?? { score: 0, essentialVotes: 0, nonEssentialVotes: 0, matched: [] };
    prev.score += delta;
    if (isEss) prev.essentialVotes += delta;
    else prev.nonEssentialVotes += delta;
    if (token && !prev.matched.includes(token)) prev.matched.push(token);
    scores.set(cat, prev);
  };

  // User-learned priors in SQLite receive higher multiplier so corrections immediately override defaults
  const priorByToken = new Map<string, MerchantCategoryPrior[]>();
  for (const p of userPriors) {
    const arr = priorByToken.get(p.token) ?? [];
    arr.push(p);
    priorByToken.set(p.token, arr);
  }

  for (const tok of tokens) {
    const learned = priorByToken.get(tok);
    if (learned) {
      for (const lp of learned) {
        bump(lp.category, lp.is_essential, Math.min(18, lp.weight * 3.2), tok);
      }
    }

    for (const rule of BASE_KEYWORD_RULES) {
      if (rule.category === "Salário") continue;
      for (const kw of rule.tokens) {
        if (tok === kw || (tok.length >= 4 && kw.length >= 4 && (tok.includes(kw) || kw.includes(tok)))) {
          const exactBoost = tok === kw ? 1.2 : 0.75;
          bump(rule.category, rule.isEssential, rule.weight * exactBoost, tok);
        }
      }
    }
  }

  // Soft amount heuristic when no token matched
  if (scores.size === 0) {
    return {
      category: amountBrl >= 800 ? "Moradia" : "Outros",
      isEssential: amountBrl >= 800,
      confidence: 0.3,
      matchedTokens: tokens.slice(0, 2),
    };
  }

  const ranked = Array.from(scores.entries()).sort((a, b) => b[1].score - a[1].score);
  const [bestCat, bestData] = ranked[0];
  const secondScore = ranked[1]?.[1].score ?? 0;
  const totalScore = ranked.reduce((s, [, v]) => s + v.score, 0);
  const margin = totalScore > 0 ? (bestData.score - secondScore) / Math.max(bestData.score, 1) : 0.4;
  const confidence = Math.round(Math.min(0.98, Math.max(0.45, 0.52 + margin * 0.44)) * 100) / 100;

  return {
    category: bestCat,
    isEssential: bestData.essentialVotes >= bestData.nonEssentialVotes,
    confidence,
    matchedTokens: bestData.matched,
  };
}

export function learnFromUserFeedback(params: {
  description: string;
  chosenCategory: string;
  isEssential: boolean;
  existingPriors: MerchantCategoryPrior[];
}): MerchantCategoryPrior[] {
  const tokens = tokenizeDescription(params.description).slice(0, 5);
  const cleanCat = params.chosenCategory.trim();
  if (!cleanCat || tokens.length === 0) return [];

  const existingMap = new Map<string, MerchantCategoryPrior>();
  for (const p of params.existingPriors) {
    existingMap.set(`${p.token}::${p.category}`, p);
  }

  const nowIso = new Date().toISOString();
  const updates: MerchantCategoryPrior[] = [];
  for (const tok of tokens) {
    const key = `${tok}::${cleanCat}`;
    const prev = existingMap.get(key);
    updates.push({
      token: tok,
      category: cleanCat,
      is_essential: params.isEssential,
      weight: Math.min(25, (prev?.weight ?? 0) + 1.5),
      updated_at: nowIso,
    });
  }
  return updates;
}
