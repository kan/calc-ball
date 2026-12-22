import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { measureOpening } from "../src/core/generator-c1";
import { measureFirstMoves } from "../src/core/generator-c2";
import {
  boardShapeOf,
  currentGeneratorVersion,
  generatePuzzle,
  isSupportedGenerator,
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
import {
  boardSolvableByTechniques,
  solvableByTechniques,
} from "../src/core/techniques";

const boards = (difficulty: Puzzle["difficulty"], count: number) =>
  Array.from({ length: count }, (_, i) =>
    generatePuzzle(`board-${i}`, difficulty),
  );

describe.each(DIFFICULTIES)("%s boards", (difficulty) => {
  const made = boards(difficulty, 150);

  it("are in range, with the difficulty's number of sets", () => {
    const version = currentGeneratorVersion(difficulty);
    const { sets, capacity } = boardShapeOf(version, difficulty);
    for (const puzzle of made) {
      expect(hasValidBubbles(puzzle)).toBe(true);
      expect(puzzle.numbers).toHaveLength(sets * 2);
      expect(Math.min(...puzzle.operators)).toBeGreaterThan(0);
      expect(puzzle.refill?.capacity).toBe(capacity);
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
      expect(boardSolvableByTechniques(puzzle, puzzle.target)).toBe(true);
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
    const { traps, formulas } = measureFirstMoves(puzzle, puzzle.target);
    if (!puzzle.refill) {
      const opening = measureOpening(fullPool(puzzle), puzzle.target);
      expect(opening).toMatchObject({ traps, formulas });
    }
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

/** The same promise for c2; 初級 came to it later, so each has its own. */
function hashOfC2(difficulty: "easy" | "normal"): string {
  const hash = createHash("sha256");
  for (let i = 0; i < 100; i += 1) {
    const puzzle = generatePuzzle(`frozen-${i}`, difficulty, "c2");
    hash.update(canonicalPuzzleDefinition(puzzle));
  }
  return hash.digest("hex");
}

it("keeps the 中級 boards of c2 frozen", () => {
  expect(hashOfC2("normal")).toMatchInlineSnapshot(
    `"0df82abe5de2784bcfc9e340fba338426d50712bf0ed204443b5b9af23320057"`,
  );
});

it("keeps the 初級 boards of c2 frozen", () => {
  expect(hashOfC2("easy")).toMatchInlineSnapshot(
    `"8bad799f6bb85983ec34d28a23ef03c2d3ca4685579cdc2a4fcf9bf631859c0f"`,
  );
});

it("keeps the boards of c3 frozen", () => {
  const hash = createHash("sha256");
  for (const difficulty of ["easy", "hard"] as const) {
    for (let i = 0; i < 100; i += 1) {
      const puzzle = generatePuzzle(`frozen-${i}`, difficulty, "c3");
      hash.update(canonicalPuzzleDefinition(puzzle));
    }
  }
  expect(hash.digest("hex")).toMatchInlineSnapshot(
    `"4fe0a5c68629a49be47ee69127d0aacd08681cd0bbcd75cf28b5029a17fd5d0f"`,
  );
});

it("knows its versions, and what each makes", () => {
  for (const difficulty of DIFFICULTIES) {
    const version = currentGeneratorVersion(difficulty);
    expect(isSupportedGenerator(version, difficulty)).toBe(true);
    expect(isSupportedGenerator("c1", difficulty)).toBe(true);
  }
  expect(isSupportedGenerator("c2", "hard")).toBe(false);
  expect(isSupportedGenerator("c3", "normal")).toBe(false);
  expect(isSupportedGenerator("c9", "easy")).toBe(false);
  expect(isSupportedGenerator("toString", "easy")).toBe(false);
  expect(() => generatePuzzle("x", "easy", "c9")).toThrow();
  expect(() => generatePuzzle("x", "hard", "c2")).toThrow();
});
