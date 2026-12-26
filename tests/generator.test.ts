import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { measureOpening } from "../src/core/generator-c1";
import { measureFirstMoves } from "../src/core/generator-c2";
import {
  boardShapeOf,
  currentGeneratorVersion,
  generatePuzzle,
  hidesTarget,
  isSupportedGenerator,
} from "../src/core/generator";
import { DIFFICULTIES, type Puzzle, hasValidBubbles } from "../src/core/model";
import { canonicalPuzzleDefinition } from "../src/core/puzzle-identity";
import { fullPool } from "../src/core/rules";
import { clearableTargets, solve } from "../src/core/solver";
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

  // The conditions fit some targets more often than others, and must not be
  // what chooses the target.
  it("have every target about as often", () => {
    const version = currentGeneratorVersion(difficulty);
    const { min, max } = boardShapeOf(version, difficulty).targets;
    const counts = Array.from(
      { length: max - min + 1 },
      (_, i) => made.filter((puzzle) => puzzle.target === min + i).length,
    );
    expect(counts.reduce((sum, n) => sum + n, 0)).toBe(made.length);
    expect(Math.min(...counts)).toBeGreaterThanOrEqual(3);
    expect(Math.max(...counts)).toBeLessThanOrEqual(30);
  });

  it("come out varied", () => {
    // Small boards for a target like 7 do repeat now and then.
    const different = new Set(made.map(canonicalPuzzleDefinition)).size;
    expect(different).toBeGreaterThan(made.length * 0.95);
  });
});

it("keeps the traps of each difficulty within its limits", () => {
  const limits = { easy: [0, 0.15], normal: [0.25, 1], hard: [0.1, 0.25] };
  for (const puzzle of DIFFICULTIES.flatMap((d) => boards(d, 100))) {
    const { traps, formulas } = measureFirstMoves(puzzle, puzzle.target);
    if (!puzzle.refill) {
      const opening = measureOpening(fullPool(puzzle), puzzle.target);
      expect(opening).toMatchObject({ traps, formulas });
    }
    const [least, most] = limits[puzzle.difficulty];
    expect(traps / formulas).toBeGreaterThanOrEqual(least);
    expect(traps / formulas).toBeLessThanOrEqual(most);
  }
});

it("makes 1 × target only where nothing else multiplies to it, and once", () => {
  const made = [
    ...boards("easy", 150),
    ...boards("normal", 150),
    ...Array.from({ length: 150 }, (_, i) =>
      generatePuzzle(`board-${i}`, "hard", "c3"),
    ),
  ];
  for (const puzzle of made) {
    // Up to 9 the target may also be what a subtraction takes away.
    if (puzzle.target < 10) continue;
    const dull = puzzle.numbers.filter((n) => n === puzzle.target).length;
    expect(dull).toBe([11, 13].includes(puzzle.target) ? 1 : 0);
  }
});

// How easily the hidden target is worked out hangs on these (DESIGN.md 13.2).
it.each([
  ["c4", [1, 3], [1, 3]],
  ["c5", [2, 6], [4, 6]],
] as const)("keeps the × and ÷ of %s within limits", (version, mul, div) => {
  for (let i = 0; i < 150; i += 1) {
    const made = generatePuzzle(`board-${i}`, "hard", version);
    const { target, numbers, operators } = made;
    const [, subtractions, times, divisions] = operators;
    const [least, most] = [7, 11, 13, 17, 19].includes(target) ? [1, 1] : mul;
    expect(times).toBeGreaterThanOrEqual(least);
    expect(times).toBeLessThanOrEqual(most);
    expect(divisions).toBeGreaterThanOrEqual(div[0]);
    expect(divisions).toBeLessThanOrEqual(div[1]);
    // Every subtraction, too, has a number well above the target.
    const large = numbers.filter((n) => n >= target + 10).length;
    expect(large).toBeGreaterThanOrEqual(subtractions);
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

it("keeps the boards of c4 frozen", () => {
  const hash = createHash("sha256");
  for (let i = 0; i < 100; i += 1) {
    const puzzle = generatePuzzle(`frozen-${i}`, "hard", "c4");
    hash.update(canonicalPuzzleDefinition(puzzle));
  }
  expect(hash.digest("hex")).toMatchInlineSnapshot(
    `"961e4f59c81822ca0a5e9db5f529213356989f718b74f8818f8a87b3f3a7608d"`,
  );
});

it("keeps the boards of c5 frozen", () => {
  const hash = createHash("sha256");
  for (let i = 0; i < 100; i += 1) {
    const puzzle = generatePuzzle(`frozen-${i}`, "hard", "c5");
    hash.update(canonicalPuzzleDefinition(puzzle));
  }
  expect(hash.digest("hex")).toMatchInlineSnapshot(
    `"a5d4bc399b4941b30763db224c2a6c826255ea4a51447a1d573317175c981bf6"`,
  );
});

it("keeps the boards of c6 frozen", () => {
  const hash = createHash("sha256");
  for (let i = 0; i < 100; i += 1) {
    const puzzle = generatePuzzle(`frozen-${i}`, "hard", "c6");
    hash.update(canonicalPuzzleDefinition(puzzle));
  }
  expect(hash.digest("hex")).toMatchInlineSnapshot(
    `"438e6614dc99968c5223a74a4d98bb928145b4a5e1c2e9d6f2ae62be0571460e"`,
  );
});

it("keeps the boards of c7 frozen", () => {
  const hash = createHash("sha256");
  for (let i = 0; i < 100; i += 1) {
    const puzzle = generatePuzzle(`frozen-${i}`, "hard", "c7");
    hash.update(canonicalPuzzleDefinition(puzzle));
  }
  expect(hash.digest("hex")).toMatchInlineSnapshot(
    `"3f99ea484e0bcf347018aca0a19185e382af507b52ee3beb7e741f6ca0669740"`,
  );
});

it("hides the target of 上級 up to c5, and of nothing else", () => {
  const hides = (version: string, difficulty: Puzzle["difficulty"]) =>
    hidesTarget(generatePuzzle("hides", difficulty, version));
  for (const version of ["c1", "c3", "c4", "c5"]) {
    expect(hides(version, "hard")).toBe(true);
  }
  expect(hides("c6", "hard")).toBe(false);
  expect(hides("c7", "hard")).toBe(false);
  for (const version of ["c1", "c2"]) {
    expect(hides(version, "easy")).toBe(false);
    expect(hides(version, "normal")).toBe(false);
  }
  expect(hides("c3", "easy")).toBe(false);
});

it("takes 10 or more away in every subtraction of c6", () => {
  for (let i = 0; i < 150; i += 1) {
    const made = generatePuzzle(`board-${i}`, "hard", "c6");
    const { target, numbers, operators } = made;
    const large = numbers.filter((n) => n >= target + 10).length;
    expect(large).toBeGreaterThanOrEqual(operators[1]);
  }
});

it("takes 10 or more away in about half the subtractions of c7", () => {
  const taken = Array.from({ length: 150 }, (_, i) =>
    generatePuzzle(`board-${i}`, "hard", "c7"),
  )
    .flatMap((puzzle) => solve(fullPool(puzzle), puzzle.target)!)
    .filter(({ operator }) => operator === "−")
    .map(({ small }) => small);
  const large = taken.filter((small) => small >= 10).length;
  expect(large / taken.length).toBeGreaterThan(0.4);
  expect(large / taken.length).toBeLessThan(0.6);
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
