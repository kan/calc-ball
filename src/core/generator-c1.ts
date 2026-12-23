/**
 * Generator c1 (DESIGN.md chapter 14). Once released it is frozen: a seed
 * code must give the same board for good, so a change of how boards are made
 * is a new version beside this one (AGENTS.md 「Generator」).
 */
import {
  type Difficulty,
  MAX_NUMBER,
  OPERATORS,
  type Operator,
  type OperatorCounts,
  type Puzzle,
  type TargetRange,
} from "./model";
import {
  type RandomSource,
  createWideSeededRandom,
  randomInt,
  shuffled,
} from "./random";
import { type Formula, type Pool, formulasFor, fullPool } from "./rules";
import { clearableTargets, keepsClearable } from "./solver";
import {
  type TechniqueId,
  decidedFormulas,
  solvableByTechniques,
} from "./techniques";

export const C1 = "c1";

export const C1_SET_COUNTS: Readonly<Record<Difficulty, number>> = {
  easy: 6,
  normal: 12,
  hard: 12,
};

/** Of c2 and c3 too. */
export const C1_TARGETS: TargetRange = { min: 6, max: 15 };

/** Tries are counted, never timed, so a seed always gives the same board. */
const MAX_ATTEMPTS = 5000;

export type Candidate = Pick<Puzzle, "target" | "numbers" | "operators">;

/** The smaller factors of the target from 2; none for 7, 11 and 13. */
export function smallFactors(target: number): number[] {
  const factors: number[] = [];
  for (let small = 2; small * small <= target; small += 1) {
    if (target % small === 0) factors.push(small);
  }
  return factors;
}

/**
 * The operators of a board: each at least once, the rest at random. A target
 * without factors has 1 × target as its only multiplication, which is seen
 * at once, so it gets no second one.
 */
export function drawOperators(
  count: number,
  target: number,
  random: RandomSource,
): Operator[] {
  const operators: Operator[] = [...OPERATORS];
  const more = OPERATORS.filter(
    (operator) => operator !== "×" || smallFactors(target).length > 0,
  );
  while (operators.length < count) {
    operators.push(more[randomInt(random, more.length)]);
  }
  return shuffled(operators, random);
}

/** Two numbers that make the target with the operator. */
export function drawFormula(
  target: number,
  operator: Operator,
  random: RandomSource,
): Formula {
  switch (operator) {
    case "+": {
      const a = 1 + randomInt(random, target - 1);
      const b = target - a;
      return { large: Math.max(a, b), operator, small: Math.min(a, b) };
    }
    case "−": {
      const small = 1 + randomInt(random, 9);
      return { large: target + small, operator, small };
    }
    case "×": {
      const factors = smallFactors(target);
      const small =
        factors.length > 0 ? factors[randomInt(random, factors.length)] : 1;
      return { large: target / small, operator, small };
    }
    case "÷": {
      const small = 2 + randomInt(random, 3);
      return { large: target * small, operator, small };
    }
  }
}

export function drawTarget(random: RandomSource): number {
  const { min, max } = C1_TARGETS;
  return min + randomInt(random, max - min + 1);
}

/** One board for the target from a random stream, not yet checked. */
export function drawCandidate(
  difficulty: Difficulty,
  target: number,
  random: RandomSource,
): Candidate {
  const operators = drawOperators(C1_SET_COUNTS[difficulty], target, random);
  const numbers = operators.flatMap((operator) => {
    const { large, small } = drawFormula(target, operator, random);
    return [large, small];
  });
  if (numbers.some((n) => n < 1 || n > MAX_NUMBER)) {
    throw new Error("A number out of range was drawn.");
  }
  return {
    target,
    numbers: numbers.sort((a, b) => a - b),
    operators: OPERATORS.map(
      (operator) => operators.filter((o) => o === operator).length,
    ) as unknown as OperatorCounts,
  };
}

/**
 * The techniques c1 judges its boards by. Named here, so that teaching the
 * player another one does not change the boards already released.
 */
const C1_TECHNIQUES: readonly TechniqueId[] = ["ONLY_PARTNER", "ONLY_OPERATOR"];

/**
 * What every difficulty asks: steps 4 to 6 of DESIGN.md 14.1. That its own
 * target is the one target that clears the board is steps 4 and 5 at once.
 */
export function isSound(candidate: Candidate, pool: Pool): boolean {
  return (
    clearableTargets(pool).join() === String(candidate.target) &&
    solvableByTechniques(pool, candidate.target, C1_TECHNIQUES)
  );
}

export interface OpeningMeasures {
  /** Different sets that make the target. */
  readonly formulas: number;
  /** How many of them the techniques decide. */
  readonly decided: number;
  /** How many of them leave a dead board. */
  readonly traps: number;
}

/** How open the first move is: what makes a board hard (DESIGN.md 2.1). */
export function measureOpening(pool: Pool, target: number): OpeningMeasures {
  const formulas = formulasFor(pool, target);
  return {
    formulas: formulas.length,
    decided: decidedFormulas(pool, target, C1_TECHNIQUES).length,
    traps: formulas.filter((f) => !keepsClearable(pool, target, f)).length,
  };
}

/**
 * What each asks of the first move besides (DESIGN.md chapter 12): few
 * formulas that spoil the clear on 初級, many on the others. 上級 differs
 * from 中級 in hiding the target, not in its boards.
 */
const C1_EASY_MAX_TRAP_PERCENT = 15;
const C1_MIN_TRAP_PERCENT = 25;

function fitsDifficulty(
  difficulty: Difficulty,
  candidate: Candidate,
  pool: Pool,
): boolean {
  const { formulas, traps } = measureOpening(pool, candidate.target);
  return difficulty === "easy"
    ? traps * 100 <= formulas * C1_EASY_MAX_TRAP_PERCENT
    : traps * 100 >= formulas * C1_MIN_TRAP_PERCENT;
}

/**
 * The target is drawn once and kept through the tries. The conditions fit
 * some targets more often than others, so drawing it anew each time would
 * favour those, and the hidden target of 上級 could be guessed.
 */
export function generateC1(seed: string, difficulty: Difficulty): Puzzle {
  const target = drawTarget(
    createWideSeededRandom(`${C1}:${difficulty}:target:${seed}`),
  );
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
    const random = createWideSeededRandom(
      `${C1}:${difficulty}:${attempt}:${seed}`,
    );
    const candidate = drawCandidate(difficulty, target, random);
    const pool = fullPool(candidate);
    if (!isSound(candidate, pool)) continue;
    if (!fitsDifficulty(difficulty, candidate, pool)) continue;
    return { generatorVersion: C1, difficulty, seed, ...candidate };
  }
  throw new Error(`No ${difficulty} board within ${MAX_ATTEMPTS} attempts.`);
}
