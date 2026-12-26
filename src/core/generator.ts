import { C1, C1_SET_COUNTS, C1_TARGETS, generateC1 } from "./generator-c1";
import { C2, C2_KINDS, generateRefilling } from "./generator-c2";
import { C3, C3_KINDS, generateC3 } from "./generator-c3";
import { C4, C4_KIND, C4_TARGETS, generateC4 } from "./generator-c4";
import { C5, generateC5 } from "./generator-c5";
import { C6, C6_KIND, generateC6 } from "./generator-c6";
import { C7, C7_KIND, generateC7 } from "./generator-c7";
import { type Difficulty, type Puzzle, type TargetRange } from "./model";

/**
 * The version new puzzles are made with. A difficulty that a new version
 * does not change stays with the old one, and so do its puzzle IDs.
 */
const CURRENT_VERSIONS: Readonly<Record<Difficulty, string>> = {
  easy: C3,
  normal: C2,
  hard: C7,
};

export function currentGeneratorVersion(difficulty: Difficulty): string {
  return CURRENT_VERSIONS[difficulty];
}

/** What the boards of a version and difficulty have in common. */
export interface BoardShape {
  readonly sets: number;
  /** How many bubbles start on the board; undefined for all of them. */
  readonly capacity?: number;
  /** What the target is drawn from. */
  readonly targets: TargetRange;
  /**
   * What tells the most of the target, where it starts hidden (DESIGN.md
   * chapter 13); undefined where it is shown.
   */
  readonly clue?: Clue;
}

/**
 * The target whose 2 to 4 times are the most, among the largest numbers (one
 * for each ÷) or among all of them; or that the most pairs add up to.
 */
export type Clue = "largest" | "multiples" | "sums";

interface VersionedGenerator {
  readonly shape: BoardShape;
  generate(seed: string): Puzzle;
}

/** Up to c5, 上級 hid its target, and the other two never did. */
const clueUpToC3 = (difficulty: Difficulty): Clue | undefined =>
  difficulty === "hard" ? "largest" : undefined;

const c1 = (difficulty: Difficulty): VersionedGenerator => ({
  shape: {
    sets: C1_SET_COUNTS[difficulty],
    targets: C1_TARGETS,
    clue: clueUpToC3(difficulty),
  },
  generate: (seed) => generateC1(seed, difficulty),
});

const c2 = (difficulty: keyof typeof C2_KINDS): VersionedGenerator => ({
  shape: { ...C2_KINDS[difficulty], targets: C1_TARGETS },
  generate: (seed) =>
    generateRefilling(C2, difficulty, C2_KINDS[difficulty], seed),
});

const c3 = (difficulty: keyof typeof C3_KINDS): VersionedGenerator => ({
  shape: {
    ...C3_KINDS[difficulty],
    targets: C1_TARGETS,
    clue: clueUpToC3(difficulty),
  },
  generate: (seed) => generateC3(seed, difficulty),
});

const c4: VersionedGenerator = {
  shape: { ...C4_KIND, targets: C4_TARGETS, clue: "sums" },
  generate: generateC4,
};

const c5: VersionedGenerator = {
  shape: { ...C4_KIND, targets: C4_TARGETS, clue: "multiples" },
  generate: generateC5,
};

const c6: VersionedGenerator = {
  shape: { ...C6_KIND, targets: C4_TARGETS },
  generate: generateC6,
};

const c7: VersionedGenerator = {
  shape: { ...C7_KIND, targets: C4_TARGETS },
  generate: generateC7,
};

/**
 * Every released version stays here, frozen (DESIGN.md chapter 14), with the
 * difficulties it makes.
 */
const GENERATORS = new Map<
  string,
  Partial<Readonly<Record<Difficulty, VersionedGenerator>>>
>([
  [C1, { easy: c1("easy"), normal: c1("normal"), hard: c1("hard") }],
  [C2, { easy: c2("easy"), normal: c2("normal") }],
  [C3, { easy: c3("easy"), hard: c3("hard") }],
  [C4, { hard: c4 }],
  [C5, { hard: c5 }],
  [C6, { hard: c6 }],
  [C7, { hard: c7 }],
]);

/** Whether the version makes boards of the difficulty. */
export function isSupportedGenerator(
  version: string,
  difficulty: Difficulty,
): boolean {
  return GENERATORS.get(version)?.[difficulty] !== undefined;
}

function generatorOf(
  version: string,
  difficulty: Difficulty,
): VersionedGenerator {
  const generator = GENERATORS.get(version)?.[difficulty];
  if (!generator) {
    throw new Error(`No ${difficulty} boards in generator ${version}.`);
  }
  return generator;
}

export function generatePuzzle(
  seed: string,
  difficulty: Difficulty,
  version: string = currentGeneratorVersion(difficulty),
): Puzzle {
  return generatorOf(version, difficulty).generate(seed);
}

export function boardShapeOf(
  version: string,
  difficulty: Difficulty,
): BoardShape {
  return generatorOf(version, difficulty).shape;
}

/**
 * Whether the board starts with its target hidden, for the player to work
 * out (DESIGN.md chapter 13). The lesson's board, which no generator made,
 * shows it.
 */
export function hidesTarget(puzzle: Puzzle): boolean {
  const { generatorVersion, difficulty } = puzzle;
  const generator = GENERATORS.get(generatorVersion)?.[difficulty];
  return generator?.shape.clue !== undefined;
}
