/**
 * Long boards for the prototype (src/core/lab/long-puzzle.ts). The sets are
 * drawn as c1 draws them; then an order to take them off is drawn, and the
 * bubbles are laid out so that this order works. So every board can be
 * cleared; src/core/lab/long-solver.ts checks it in the tests.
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
import {
  LAB_VERSION,
  type LongKind,
  type LongLayout,
  type LongPuzzle,
} from "./long-puzzle";

export interface LongOptions {
  readonly kind: LongKind;
  readonly sets: number;
  /** 重なり: the deepest a pile may be, the top included. */
  readonly layers: number;
  /** 補充: how many bubbles the board holds. A multiple of 3. */
  readonly capacity: number;
}

/** No more bubbles can be chosen at once than on today's largest board. */
export const MAX_OPEN = 36;

/** Tries are counted, never timed, so a seed always gives the same board. */
const MAX_ATTEMPTS = 200;

/**
 * How many piles: about a quarter more than the fewest that hold every
 * bubble, so that not all of them are as deep.
 */
export function pileCount(sets: number, layers: number): number {
  return Math.min(MAX_OPEN, Math.ceil((sets * 3 * 1.25) / layers));
}

/** Whether the options make a board at all. */
export function fitsOptions(options: LongOptions): boolean {
  const bubbles = options.sets * 3;
  if (options.kind === "stack") {
    return (
      options.layers >= 2 &&
      pileCount(options.sets, options.layers) * options.layers >= bubbles
    );
  }
  return (
    options.capacity % 3 === 0 &&
    options.capacity >= 6 &&
    options.capacity <= MAX_OPEN &&
    options.capacity < bubbles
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

/** Picks without putting back, each as likely as its weight. */
function pickWeighted(
  weights: readonly number[],
  count: number,
  random: RandomSource,
): number[] | undefined {
  const left = [...weights];
  const picked: number[] = [];
  for (let i = 0; i < count; i += 1) {
    const total = left.reduce((sum, w) => sum + w, 0);
    if (total <= 0) return undefined;
    let point = random.next() * total;
    let index = left.findIndex((w) => {
      point -= w;
      return point < 0;
    });
    if (index < 0) index = left.findLastIndex((w) => w > 0);
    picked.push(index);
    left[index] = 0;
  }
  return picked;
}

/**
 * The piles are built from the bottom, laying the sets from the last one
 * taken off: then each set lies on top when its turn comes. The three of a
 * set go to three piles, so none covers another.
 */
function layPiles(
  sets: readonly BubbleId[][],
  options: LongOptions,
  random: RandomSource,
): LongLayout | undefined {
  const piles: BubbleId[][] = Array.from(
    { length: pileCount(options.sets, options.layers) },
    () => [],
  );
  for (const set of [...sets].reverse()) {
    const weights = piles.map((pile) => (options.layers - pile.length) ** 2);
    const picked = pickWeighted(weights, 3, random);
    if (!picked) return undefined;
    shuffled(set, random).forEach((id, i) => piles[picked[i]].push(id));
  }
  return {
    kind: "stack",
    piles: piles
      .filter((pile) => pile.length > 0)
      .map((pile) => [...pile].reverse()),
  };
}

/**
 * The queue is drawn one place at a time, at random among the bubbles that
 * still leave each set out in time for its turn: the set taken off `i`-th
 * (from 0) has to be out before `capacity + 3i`.
 */
function layQueue(
  sets: readonly BubbleId[][],
  options: LongOptions,
  random: RandomSource,
): LongLayout {
  const due = new Map<BubbleId, number>();
  sets.forEach((set, i) => {
    for (const id of set) due.set(id, options.capacity + 3 * i);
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
  return { kind: "refill", order, capacity: options.capacity };
}

export function generateLong(seed: string, options: LongOptions): LongPuzzle {
  if (!fitsOptions(options)) throw new Error("The options make no board.");
  const name = `${LAB_VERSION}:${options.kind}:${options.sets}:${options.layers}:${options.capacity}`;
  const target = drawTarget(createWideSeededRandom(`${name}:target:${seed}`));
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
    const random = createWideSeededRandom(`${name}:${attempt}:${seed}`);
    const formulas = drawOperators(options.sets, target, random).map(
      (operator) => drawFormula(target, operator, random),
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
    const sets = shuffled(toMoves(puzzle, formulas), random);
    const layout =
      options.kind === "stack"
        ? layPiles(sets, options, random)
        : layQueue(sets, options, random);
    if (layout) return { puzzle, layout };
  }
  throw new Error(`No board within ${MAX_ATTEMPTS} attempts.`);
}
