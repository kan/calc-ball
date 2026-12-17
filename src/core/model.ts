/**
 * The puzzle and how its bubbles are numbered (docs/DATA_CONTRACT.md
 * 「盤面の表現」). Positions, speeds, sizes and colours are the screen's and
 * never appear here.
 */

/** In the order the contract counts them. */
export const OPERATORS = ["+", "−", "×", "÷"] as const;
export type Operator = (typeof OPERATORS)[number];

export const DIFFICULTIES = ["easy", "normal", "hard"] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

export function isDifficulty(value: unknown): value is Difficulty {
  return DIFFICULTIES.includes(value as Difficulty);
}

/** The mode belongs to an attempt, not to the puzzle. */
export const MODES = ["normal", "provisional"] as const;
export type Mode = (typeof MODES)[number];

export function isMode(value: unknown): value is Mode {
  return MODES.includes(value as Mode);
}

export const MIN_NUMBER = 1;
export const MAX_NUMBER = 60;
export const MIN_TARGET = 6;
export const MAX_TARGET = 15;

/** How many of each operator, in the order of OPERATORS. */
export type OperatorCounts = readonly [number, number, number, number];

export interface Puzzle {
  readonly generatorVersion: string;
  readonly difficulty: Difficulty;
  readonly seed: string;
  /** The true target. The provisional one is the play's (src/core/play.ts). */
  readonly target: number;
  /** Ascending; its length is twice the number of sets. */
  readonly numbers: readonly number[];
  readonly operators: OperatorCounts;
}

/** The part of a puzzle that says what each bubble is. */
export type BubbleSet = Pick<Puzzle, "numbers" | "operators">;

/**
 * A bubble's number: 0 to 2n−1 is the index in `numbers`; the operators
 * follow from 2n in the order of OPERATORS.
 */
export type BubbleId = number;

export function setCount(bubbles: BubbleSet): number {
  return bubbles.numbers.length / 2;
}

export function bubbleCount(bubbles: BubbleSet): number {
  return bubbles.numbers.length + setCount(bubbles);
}

export function isNumberBubble(bubbles: BubbleSet, id: BubbleId): boolean {
  return id < bubbles.numbers.length;
}

/** The operator of an operator bubble. */
export function operatorOf(bubbles: BubbleSet, id: BubbleId): Operator {
  let rest = id - bubbles.numbers.length;
  for (const [index, count] of bubbles.operators.entries()) {
    if (rest >= 0 && rest < count) return OPERATORS[index];
    rest -= count;
  }
  throw new Error(`Bubble ${id} is not an operator.`);
}

/** A set taken off the board: `[larger number, operator, smaller number]`. */
export type Move = readonly [BubbleId, BubbleId, BubbleId];

function isInteger(value: unknown, min: number, max: number): value is number {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= min &&
    value <= max
  );
}

const MAX_SETS = 30;

/** Whether the values could be a board: shape and ranges only. */
export function hasValidBubbles(value: {
  readonly target?: unknown;
  readonly numbers?: unknown;
  readonly operators?: unknown;
}): value is Pick<Puzzle, "target" | "numbers" | "operators"> {
  const { target, numbers, operators } = value;
  if (!isInteger(target, MIN_TARGET, MAX_TARGET)) return false;
  if (!Array.isArray(numbers) || !Array.isArray(operators)) return false;
  return (
    numbers.length >= 2 &&
    numbers.length <= MAX_SETS * 2 &&
    numbers.length % 2 === 0 &&
    numbers.every(
      (n, i) =>
        isInteger(n, MIN_NUMBER, MAX_NUMBER) &&
        (i === 0 || numbers[i - 1] <= n),
    ) &&
    operators.length === OPERATORS.length &&
    operators.every((n) => isInteger(n, 0, MAX_SETS)) &&
    operators.reduce((sum, n) => sum + n, 0) === numbers.length / 2
  );
}
