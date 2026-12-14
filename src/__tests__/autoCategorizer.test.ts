import { describe, expect, test } from "bun:test";
import { learnFromUserFeedback, predictCategory, tokenizeDescription } from "../engines/autoCategorizer";

describe("self-learning autoCategorizer Naive Bayes engine", () => {
  test("tokenizes accents cleanly and matches Brazilian merchants cold-start", () => {
    expect(tokenizeDescription("Compra Supermercado Carrefour 02/10")).toContain("supermercado");

    const grocery = predictCategory("Supermercado Carrefour Express", 240, [], "expense");
    expect(grocery.category).toBe("Alimentação");
    expect(grocery.isEssential).toBe(true);

    const ride = predictCategory("Uber Viagem Centro", 28, [], "expense");
    expect(ride.category).toBe("Transporte");

    const income = predictCategory("Crédito Salário", 6000, [], "income");
    expect(income.category).toBe("Salário");
  });

  test("learnFromUserFeedback adapts future predictions when user re-labels a merchant", () => {
    const initialPriors = learnFromUserFeedback({
      description: "Padaria Artesanal Bella",
      chosenCategory: "Lazer",
      isEssential: false,
      existingPriors: [],
    });
    const reinforcedPriors = learnFromUserFeedback({
      description: "Padaria Artesanal Bella",
      chosenCategory: "Lazer",
      isEssential: false,
      existingPriors: initialPriors,
    });

    const pred = predictCategory("Padaria Artesanal", 42, reinforcedPriors, "expense");
    expect(pred.category).toBe("Lazer");
    expect(pred.isEssential).toBe(false);
    expect(pred.confidence).toBeGreaterThan(0.5);
  });
});
