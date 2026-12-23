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

/**
 * 上級 starts with its target hidden, for the player to work out
 * (DESIGN.md chapter 13).
 */
export function hidesTarget(difficulty: Difficulty): boolean {
  return difficulty === "hard";
}

export const MIN_NUMBER = 1;
export const MAX_NUMBER = 60;
/** Of any board; each version of the generator has its own TargetRange. */
export const MIN_TARGET = 6;
export const MAX_TARGET = 20;

export interface TargetRange {
  readonly min: number;
  readonly max: number;
}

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
  /** Absent where every bubble is on the board from the start. */
  readonly refill?: Refill;
}

/** How many bubbles come out of the queue for each set taken off. */
export const REFILL_SIZE = 3;

/** 補充 (DESIGN.md 3.1): the board holds some bubbles, and the rest wait. */
export interface Refill {
  /** How many bubbles start on the board. */
  readonly capacity: number;
  /**
   * Every bubble in the order it comes out; the first `capacity` start on
   * the board. Equal bubbles come in id order, so a board has one form.
   */
  readonly order: readonly BubbleId[];
}

/** The part of a puzzle that says what each bubble is. */
export type BubbleSet = Pick<Puzzle, "numbers" | "operators">;

/** The bubbles, and when each comes out. */
export type RefillingSet = Pick<Puzzle, "numbers" | "operators" | "refill">;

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

/** What a bubble says: equal ones are interchangeable. */
export function bubbleValue(
  bubbles: BubbleSet,
  id: BubbleId,
): number | Operator {
  return isNumberBubble(bubbles, id)
    ? bubbles.numbers[id]
    : operatorOf(bubbles, id);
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

/** Whether the value could be the refill of the board: shape only. */
export function isValidRefill(
  bubbles: BubbleSet,
  value: unknown,
): value is Refill {
  if (typeof value !== "object" || value === null) return false;
  const { capacity, order } = value as Partial<Record<keyof Refill, unknown>>;
  const total = bubbleCount(bubbles);
  if (
    !isInteger(capacity, REFILL_SIZE, total - REFILL_SIZE) ||
    capacity % REFILL_SIZE !== 0 ||
    !Array.isArray(order) ||
    order.length !== total ||
    !order.every((id) => isInteger(id, 0, total - 1)) ||
    new Set(order).size !== total
  ) {
    return false;
  }
  const latest = new Map<number | Operator, BubbleId>();
  return order.every((id: BubbleId) => {
    const value = bubbleValue(bubbles, id);
    const inIdOrder = (latest.get(value) ?? -1) < id;
    latest.set(value, id);
    return inIdOrder;
  });
}
