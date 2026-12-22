/**
 * The techniques taught to the player, shared by the hints and the generator
 * (DESIGN.md chapter 10). Both are sound on a board that can be cleared:
 * every bubble is used by some set, so a bubble with a single use must be
 * used that way, and taking that set off first cannot spoil the rest.
 */
import {
  MAX_NUMBER,
  type Move,
  OPERATORS,
  type Operator,
  type RefillingSet,
  setCount,
} from "./model";
import {
  type Formula,
  type Pool,
  bubblesFor,
  formulasFor,
  openBubbles,
  poolOf,
  remainingBubbles,
  without,
} from "./rules";

export type TechniqueStep =
  /** 相手が 1 つ: `number` makes the target in one way only. */
  | {
      readonly id: "ONLY_PARTNER";
      readonly number: number;
      readonly formula: Formula;
      /**
       * LARGE_NUMBER, the view that finds it: a number above the target
       * cannot be added or multiplied, so its partners are few.
       */
      readonly largeNumber: boolean;
    }
  /** 使い道が 1 つ: one pair of numbers only makes the target with it. */
  | {
      readonly id: "ONLY_OPERATOR";
      readonly operator: Operator;
      readonly formula: Formula;
    };

export type TechniqueId = TechniqueStep["id"];

/** Every technique, in the order the hints prefer them. */
const ALL_TECHNIQUES: readonly TechniqueId[] = [
  "ONLY_PARTNER",
  "ONLY_OPERATOR",
];

/** Every place the techniques apply, the largest numbers first. */
export function findTechniques(
  pool: Pool,
  target: number,
  techniques: readonly TechniqueId[] = ALL_TECHNIQUES,
): TechniqueStep[] {
  return techniques.flatMap((id) => FINDERS[id](pool, target));
}

const FINDERS: Readonly<
  Record<TechniqueId, (pool: Pool, target: number) => TechniqueStep[]>
> = { ONLY_PARTNER: findOnlyPartners, ONLY_OPERATOR: findOnlyOperators };

function findOnlyPartners(pool: Pool, target: number): TechniqueStep[] {
  const formulas = formulasFor(pool, target);
  const steps: TechniqueStep[] = [];
  for (let number = MAX_NUMBER; number >= 1; number -= 1) {
    if (pool.numbers[number] === 0) continue;
    const uses = formulas.filter(
      ({ large, small }) => large === number || small === number,
    );
    if (uses.length === 1) {
      steps.push({
        id: "ONLY_PARTNER",
        number,
        formula: uses[0],
        largeNumber: number > target,
      });
    }
  }
  return steps;
}

function findOnlyOperators(pool: Pool, target: number): TechniqueStep[] {
  const formulas = formulasFor(pool, target);
  const steps: TechniqueStep[] = [];
  for (const [index, operator] of OPERATORS.entries()) {
    if (pool.operators[index] === 0) continue;
    const uses = formulas.filter((formula) => formula.operator === operator);
    if (uses.length === 1) {
      steps.push({ id: "ONLY_OPERATOR", operator, formula: uses[0] });
    }
  }
  return steps;
}

/** The different sets the techniques decide on this board. */
export function decidedFormulas(
  pool: Pool,
  target: number,
  techniques?: readonly TechniqueId[],
): Formula[] {
  const seen = new Map<string, Formula>();
  for (const { formula } of findTechniques(pool, target, techniques)) {
    seen.set(`${formula.large}${formula.operator}${formula.small}`, formula);
  }
  return [...seen.values()];
}

/**
 * Whether the techniques alone clear the board. The order they are used in
 * does not matter: taking a set off only removes uses, so a use that was the
 * only one stays the only one.
 */
export function solvableByTechniques(
  pool: Pool,
  target: number,
  techniques?: readonly TechniqueId[],
): boolean {
  let rest = pool;
  while (rest.numbers.some((count) => count > 0)) {
    const [step] = findTechniques(rest, target, techniques);
    if (!step) return false;
    rest = without(rest, step.formula);
  }
  return rest.operators.every((count) => count === 0);
}

/**
 * The sets the techniques decide that can be taken off now (DESIGN.md
 * chapter 10): decided by all that is left, the queue included, and wholly
 * on the board.
 */
export function decidedMoves(
  board: RefillingSet,
  moves: readonly Move[],
  target: number,
  techniques?: readonly TechniqueId[],
): Move[] {
  const open = openBubbles(board, moves);
  const pool = poolOf(board, remainingBubbles(board, moves));
  return decidedFormulas(pool, target, techniques)
    .map((formula) => bubblesFor(board, open, formula))
    .filter((move) => move !== undefined);
}

/** solvableByTechniques in the order the bubbles come out (DESIGN.md 14.1). */
export function boardSolvableByTechniques(
  board: RefillingSet,
  target: number,
  techniques?: readonly TechniqueId[],
): boolean {
  const moves: Move[] = [];
  while (moves.length < setCount(board)) {
    const [move] = decidedMoves(board, moves, target, techniques);
    if (!move) return false;
    moves.push(move);
  }
  return true;
}
