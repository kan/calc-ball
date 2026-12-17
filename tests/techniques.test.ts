import { describe, expect, it } from "vitest";
import { drawCandidate, drawTarget } from "../src/core/generator-c1";
import { createWideSeededRandom } from "../src/core/random";
import { fullPool } from "../src/core/rules";
import { isClearable, keepsClearable } from "../src/core/solver";
import {
  decidedFormulas,
  findTechniques,
  solvableByTechniques,
} from "../src/core/techniques";
import { UNDECIDED, handMade } from "./helpers";

describe("ONLY_PARTNER", () => {
  it("finds a number with one partner and one operator", () => {
    const pool = fullPool(handMade(15, [45, 3, 12, 3], [1, 0, 0, 1]));
    expect(findTechniques(pool, 15)[0]).toEqual({
      id: "ONLY_PARTNER",
      number: 45,
      formula: { large: 45, operator: "÷", small: 3 },
      largeNumber: true,
    });
  });

  it("does not apply to a number with two partners", () => {
    // 2 goes with 8 and with 5.
    const pool = fullPool(handMade(10, [2, 8, 5, 2], [1, 0, 1, 0]));
    const numbers = findTechniques(pool, 10).flatMap((step) =>
      step.id === "ONLY_PARTNER" ? [step.number] : [],
    );
    expect(numbers).toEqual([8, 5]);
  });

  it("does not apply to one partner that two operators allow", () => {
    // 10 × 1 and 10 ÷ 1.
    const pool = fullPool(handMade(10, [10, 1, 10, 1], [0, 0, 1, 1]));
    expect(findTechniques(pool, 10).map((step) => step.id)).toEqual([
      "ONLY_OPERATOR",
      "ONLY_OPERATOR",
    ]);
  });

  it("does not call a number at or below the target large", () => {
    const pool = fullPool(handMade(10, [8, 2], [1, 0, 0, 0]));
    expect(findTechniques(pool, 10)[0]).toMatchObject({
      number: 8,
      largeNumber: false,
    });
  });
});

describe("ONLY_OPERATOR", () => {
  it("finds an operator with one pair of numbers", () => {
    const pool = fullPool(handMade(10, [5, 2, 8, 2], [1, 0, 1, 0]));
    expect(findTechniques(pool, 10)).toContainEqual({
      id: "ONLY_OPERATOR",
      operator: "×",
      formula: { large: 5, operator: "×", small: 2 },
    });
  });

  it("does not apply to an operator with two pairs", () => {
    const pool = fullPool(handMade(10, [7, 3, 8, 2], [2, 0, 0, 0]));
    expect(findTechniques(pool, 10).map((step) => step.id)).not.toContain(
      "ONLY_OPERATOR",
    );
  });
});

describe("both techniques", () => {
  it("never decide a set that spoils the clear", () => {
    for (let i = 0; i < 300; i += 1) {
      const random = createWideSeededRandom(`sound:${i}`);
      const candidate = drawCandidate("normal", drawTarget(random), random);
      const pool = fullPool(candidate);
      for (const formula of decidedFormulas(pool, candidate.target)) {
        expect(keepsClearable(pool, candidate.target, formula)).toBe(true);
      }
    }
  });

  it("solve a board step by step, or say they cannot", () => {
    const solvable = fullPool(
      handMade(10, [7, 3, 13, 3, 40, 4, 5, 2], [1, 1, 1, 1]),
    );
    expect(solvableByTechniques(solvable, 10)).toBe(true);
    const open = fullPool(UNDECIDED);
    expect(findTechniques(open, 6)).toEqual([]);
    expect(isClearable(open, 6)).toBe(true);
    expect(solvableByTechniques(open, 6)).toBe(false);
    const dead = fullPool(handMade(10, [8, 2, 5, 5], [1, 0, 1, 0]));
    expect(solvableByTechniques(dead, 10)).toBe(false);
  });
});
