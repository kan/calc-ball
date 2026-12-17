import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { C1_SET_COUNTS, measureOpening } from "../src/core/generator-c1";
import {
  CURRENT_GENERATOR_VERSION,
  generatePuzzle,
  isSupportedGeneratorVersion,
} from "../src/core/generator";
import {
  DIFFICULTIES,
  MAX_TARGET,
  MIN_TARGET,
  type Puzzle,
  hasValidBubbles,
} from "../src/core/model";
import { canonicalPuzzleDefinition } from "../src/core/puzzle-identity";
import { fullPool } from "../src/core/rules";
import { clearableTargets } from "../src/core/solver";
import { solvableByTechniques } from "../src/core/techniques";

const boards = (difficulty: Puzzle["difficulty"], count: number) =>
  Array.from({ length: count }, (_, i) =>
    generatePuzzle(`board-${i}`, difficulty),
  );

describe.each(DIFFICULTIES)("%s boards", (difficulty) => {
  const made = boards(difficulty, 150);

  it("are in range, with the difficulty's number of sets", () => {
    for (const puzzle of made) {
      expect(hasValidBubbles(puzzle)).toBe(true);
      expect(puzzle.numbers).toHaveLength(C1_SET_COUNTS[difficulty] * 2);
      expect(Math.min(...puzzle.operators)).toBeGreaterThan(0);
    }
  });

  it("clear with their target and with no other", () => {
    for (const puzzle of made) {
      expect(clearableTargets(fullPool(puzzle))).toEqual([puzzle.target]);
    }
  });

  it("are solved by the techniques alone", () => {
    for (const puzzle of made) {
      expect(solvableByTechniques(fullPool(puzzle), puzzle.target)).toBe(true);
    }
  });

  // The conditions fit some targets more often than others: were they allowed
  // to choose the target, the hidden one of 上級 could be guessed.
  it("have every target about as often", () => {
    for (let target = MIN_TARGET; target <= MAX_TARGET; target += 1) {
      const count = made.filter((puzzle) => puzzle.target === target).length;
      expect(count).toBeGreaterThanOrEqual(5);
      expect(count).toBeLessThanOrEqual(30);
    }
  });

  it("come out varied", () => {
    // Small boards for a target like 7 do repeat now and then.
    const different = new Set(made.map(canonicalPuzzleDefinition)).size;
    expect(different).toBeGreaterThan(made.length * 0.95);
  });
});

it("makes easy boards with few traps, and the others with many", () => {
  for (const puzzle of DIFFICULTIES.flatMap((d) => boards(d, 100))) {
    const { traps, formulas } = measureOpening(fullPool(puzzle), puzzle.target);
    if (puzzle.difficulty === "easy") {
      expect(traps / formulas).toBeLessThanOrEqual(0.15);
    } else {
      expect(traps / formulas).toBeGreaterThanOrEqual(0.25);
    }
  }
});

it("makes 1 × target only where nothing else multiplies to it, and once", () => {
  for (const puzzle of DIFFICULTIES.flatMap((d) => boards(d, 150))) {
    // Up to 9 the target may also be what a subtraction takes away.
    if (puzzle.target < 10) continue;
    const dull = puzzle.numbers.filter((n) => n === puzzle.target).length;
    expect(dull).toBe([11, 13].includes(puzzle.target) ? 1 : 0);
  }
});

it("gives the same board for the same seed", () => {
  for (const difficulty of DIFFICULTIES) {
    expect(generatePuzzle("same", difficulty)).toEqual(
      generatePuzzle("same", difficulty),
    );
  }
  expect(generatePuzzle("a", "easy")).not.toEqual(generatePuzzle("b", "easy"));
});

/**
 * The released boards must never change: a shared seed code, a saved game
 * and, later, the server's check all rebuild them (AGENTS.md 「Generator」).
 * If this fails, add a new version instead of changing c1 or this hash.
 */
it("keeps the boards of c1 frozen", () => {
  const hash = createHash("sha256");
  for (const difficulty of DIFFICULTIES) {
    for (let i = 0; i < 100; i += 1) {
      const puzzle = generatePuzzle(`frozen-${i}`, difficulty, "c1");
      hash.update(canonicalPuzzleDefinition(puzzle));
    }
  }
  expect(hash.digest("hex")).toMatchInlineSnapshot(
    `"3a79180242ec065dd81f60418d28499b6876f9349f197fad415fffc4f5a5de14"`,
  );
});

it("knows its versions", () => {
  expect(isSupportedGeneratorVersion(CURRENT_GENERATOR_VERSION)).toBe(true);
  expect(isSupportedGeneratorVersion("c9")).toBe(false);
  expect(isSupportedGeneratorVersion("toString")).toBe(false);
  expect(() => generatePuzzle("x", "easy", "c9")).toThrow();
});
