/**
 * Generator c1 (DESIGN.md chapter 14). Once released it is frozen: a seed
 * code must give the same board for good, so a change of how boards are made
 * is a new version beside this one (AGENTS.md 「Generator」).
 */
import {
  type Difficulty,
  MAX_NUMBER,
  MAX_TARGET,
  MIN_TARGET,
  OPERATORS,
  type Operator,
  type OperatorCounts,
  type Puzzle,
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
  easy: 8,
  normal: 12,
  hard: 12,
};

/** Tries are counted, never timed, so a seed always gives the same board. */
const MAX_ATTEMPTS = 5000;

export type Candidate = Pick<Puzzle, "target" | "numbers" | "operators">;

/** The operators of a board: each at least once, the rest at random. */
function drawOperators(count: number, random: RandomSource): Operator[] {
  const operators: Operator[] = [...OPERATORS];
  while (operators.length < count) {
    operators.push(OPERATORS[randomInt(random, OPERATORS.length)]);
  }
  return shuffled(operators, random);
}

/** Two numbers that make the target with the operator. */
function drawFormula(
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
      const divisors: number[] = [];
      for (let small = 1; small * small <= target; small += 1) {
        if (target % small === 0) divisors.push(small);
      }
      // 1 × target is dull; keep it to one in three where there is another.
      const proper = divisors.slice(1);
      const small =
        proper.length > 0 && randomInt(random, 3) > 0
          ? proper[randomInt(random, proper.length)]
          : 1;
      return { large: target / small, operator, small };
    }
    case "÷": {
      const small = 2 + randomInt(random, 3);
      return { large: target * small, operator, small };
    }
  }
}

export function drawTarget(random: RandomSource): number {
  return MIN_TARGET + randomInt(random, MAX_TARGET - MIN_TARGET + 1);
}

/** One board for the target from a random stream, not yet checked. */
export function drawCandidate(
  difficulty: Difficulty,
  target: number,
  random: RandomSource,
): Candidate {
  const operators = drawOperators(C1_SET_COUNTS[difficulty], random);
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
 * What 上級 asks of the first move besides (DESIGN.md chapter 12): few sets
 * the techniques decide, and many formulas that spoil the clear. Measured
 * with scripts/measure-generator.ts: about 15% of the 12-set boards fit.
 */
const C1_HARD_MAX_DECIDED = 4;
const C1_HARD_MIN_TRAP_PERCENT = 30;

function fitsDifficulty(
  difficulty: Difficulty,
  candidate: Candidate,
  pool: Pool,
): boolean {
  if (difficulty !== "hard") return true;
  const { formulas, decided, traps } = measureOpening(pool, candidate.target);
  return (
    decided <= C1_HARD_MAX_DECIDED &&
    traps * 100 >= formulas * C1_HARD_MIN_TRAP_PERCENT
  );
}

/**
 * The target is drawn once and kept through the tries. The hard conditions
 * fit some targets far more often than others (6 over 13 a hundred to one),
 * so drawing it anew each time would let the provisional mode be won by
 * guessing 6.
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
