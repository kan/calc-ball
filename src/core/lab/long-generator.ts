/**
 * Long boards for the prototype (src/core/lab/long-puzzle.ts). The sets are
 * drawn as c1 draws them; then an order to take them off is drawn, and the
 * queue is laid out so that this order works. So every board can be cleared;
 * src/core/lab/long-solver.ts checks it in the tests.
 *
 * Not checked, unlike c1: that the techniques alone clear it, and how many
 * first moves spoil the clear. The target is shown, so it need not be the
 * only one that clears the board.
 */
import { drawFormula, drawOperators, drawTarget } from "../generator-c1";
import {
  type BubbleId,
  OPERATORS,
  type OperatorCounts,
  type Puzzle,
} from "../model";
import { type Formula } from "../rules";
import { type RandomSource, createWideSeededRandom, shuffled } from "../random";
import { LAB_VERSION, type LongPuzzle, REFILL } from "./long-puzzle";

export interface LongOptions {
  readonly sets: number;
  /** How many bubbles the board holds. A multiple of 3. */
  readonly capacity: number;
}

/** No more bubbles can be chosen at once than on today's largest board. */
export const MAX_OPEN = 36;

/** Whether the options make a board at all. */
export function fitsOptions({ sets, capacity }: LongOptions): boolean {
  return (
    capacity % REFILL === 0 &&
    capacity >= 6 &&
    capacity <= MAX_OPEN &&
    capacity < sets * 3
  );
}

/** The sets as bubbles of the puzzle: equal values take the lowest ids free. */
function toMoves(puzzle: Puzzle, formulas: readonly Formula[]): BubbleId[][] {
  const takenNumbers = new Set<BubbleId>();
  const nextOperator = OPERATORS.map(
    (_, index) =>
      puzzle.numbers.length +
      puzzle.operators.slice(0, index).reduce((sum, n) => sum + n, 0),
  );
  const take = (value: number) => {
    const id = puzzle.numbers.findIndex(
      (n, i) => n === value && !takenNumbers.has(i),
    );
    takenNumbers.add(id);
    return id;
  };
  return formulas.map((formula) => {
    const large = take(formula.large);
    const small = take(formula.small);
    const index = OPERATORS.indexOf(formula.operator);
    const operator = nextOperator[index];
    nextOperator[index] += 1;
    return [large, operator, small];
  });
}

/**
 * The queue is drawn one place at a time, at random among the bubbles that
 * still leave each set out in time for its turn: the set taken off `i`-th
 * (from 0) has to be out before `capacity + 3i`.
 */
function drawOrder(
  sets: readonly BubbleId[][],
  capacity: number,
  random: RandomSource,
): BubbleId[] {
  const due = new Map<BubbleId, number>();
  sets.forEach((set, i) => {
    for (const id of set) due.set(id, capacity + REFILL * i);
  });
  let left = [...due.keys()];
  const order: BubbleId[] = [];
  /** Whether the rest can still come out in time from `place` on. */
  const inTime = (rest: readonly BubbleId[], place: number) =>
    rest
      .map((id) => due.get(id)!)
      .sort((a, b) => a - b)
      .every((limit, k) => place + k < limit);
  while (left.length > 0) {
    const place = order.length;
    const next =
      shuffled(left, random).find((id) =>
        inTime(
          left.filter((other) => other !== id),
          place + 1,
        ),
      ) ?? left[0];
    order.push(next);
    left = left.filter((id) => id !== next);
  }
  return order;
}

export function generateLong(seed: string, options: LongOptions): LongPuzzle {
  if (!fitsOptions(options)) throw new Error("The options make no board.");
  const { sets, capacity } = options;
  const name = `${LAB_VERSION}:${sets}:${capacity}`;
  const target = drawTarget(createWideSeededRandom(`${name}:target:${seed}`));
  const random = createWideSeededRandom(`${name}:${seed}`);
  const formulas = drawOperators(sets, target, random).map((operator) =>
    drawFormula(target, operator, random),
  );
  const puzzle: Puzzle = {
    generatorVersion: LAB_VERSION,
    difficulty: "normal",
    seed,
    target,
    numbers: formulas
      .flatMap(({ large, small }) => [large, small])
      .sort((a, b) => a - b),
    operators: OPERATORS.map(
      (operator) => formulas.filter((f) => f.operator === operator).length,
    ) as unknown as OperatorCounts,
  };
  const moves = shuffled(toMoves(puzzle, formulas), random);
  return { puzzle, order: drawOrder(moves, capacity, random), capacity };
}
