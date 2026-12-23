/**
 * Generator c2: boards with 補充 (DESIGN.md 3.1 and 14.1), for 初級 and 中級.
 * The sets are drawn as c1 draws them, then an order to take them off, and
 * then an order for the bubbles to come out that lets it work. Once released
 * it is frozen, as c1 is.
 */
import { drawFormula, drawOperators, drawTarget } from "./generator-c1";
import {
  type BubbleId,
  type Difficulty,
  type Move,
  OPERATORS,
  type Operator,
  type OperatorCounts,
  type Puzzle,
  REFILL_SIZE,
  type RefillingSet,
  bubbleValue,
} from "./model";
import { type RandomSource, createWideSeededRandom, shuffled } from "./random";
import { type Formula, type Pool, fullPool, openMoves } from "./rules";
import { clearableTargets, isBoardClearable, takeInTurn } from "./solver";
import { type TechniqueId, boardSolvableByTechniques } from "./techniques";

export const C2 = "c2";

/** What a kind of board asks for (DESIGN.md chapter 12). */
export interface RefillingKind {
  readonly sets: number;
  readonly capacity: number;
  /** Of the first moves, how many percent may, or have to, spoil the clear. */
  readonly minTrapPercent: number;
  readonly maxTrapPercent: number;
}

export const C2_KINDS: Readonly<Record<"easy" | "normal", RefillingKind>> = {
  easy: { sets: 12, capacity: 24, minTrapPercent: 0, maxTrapPercent: 15 },
  normal: { sets: 18, capacity: 24, minTrapPercent: 25, maxTrapPercent: 100 },
};

/** How the target and the sets are drawn; as in c1 unless given. */
export interface SetDrawing {
  target(random: RandomSource): number;
  operators(count: number, target: number, random: RandomSource): Operator[];
  formula(target: number, operator: Operator, random: RandomSource): Formula;
  /**
   * The order of a clear that the bubbles come out for; the sets as drawn,
   * at random, unless given. Undefined turns the candidate down.
   */
  order?(
    pool: Pool,
    target: number,
    random: RandomSource,
  ): readonly Formula[] | undefined;
}

const C1_DRAWING: SetDrawing = {
  target: drawTarget,
  operators: drawOperators,
  formula: drawFormula,
};

/** Tries are counted, never timed, so a seed always gives the same board. */
const MAX_ATTEMPTS = 5000;

/** Named here for the same reason as c1's (src/core/generator-c1.ts). */
export const C2_TECHNIQUES: readonly TechniqueId[] = [
  "ONLY_PARTNER",
  "ONLY_OPERATOR",
];

type Candidate = Required<
  Pick<Puzzle, "target" | "numbers" | "operators" | "refill">
>;

/**
 * The order is drawn one place at a time, at random among the bubbles that
 * still leave each set out in time for its turn: the set taken off `i`-th
 * (from 0) has to be out before `capacity + 3i`.
 */
function drawOrder(
  sets: readonly Move[],
  capacity: number,
  random: RandomSource,
): BubbleId[] {
  const due = new Map<BubbleId, number>();
  sets.forEach((set, i) => {
    for (const id of set) due.set(id, capacity + REFILL_SIZE * i);
  });
  /**
   * Whether the bubbles can still come out in time from `place` on. They are
   * always in the order they are due, as `due` is and `left` stays.
   */
  const inTime = (rest: readonly BubbleId[], place: number) =>
    rest.every((id, k) => place + k < due.get(id)!);
  let left = [...due.keys()];
  const order: BubbleId[] = [];
  while (left.length > 0) {
    // There always is one: the bubble due first.
    const next = shuffled(left, random).find((id) =>
      inTime(
        left.filter((other) => other !== id),
        order.length + 1,
      ),
    )!;
    order.push(next);
    left = left.filter((id) => id !== next);
  }
  return order;
}

/** The same order with equal bubbles in id order (Refill in model.ts). */
function withEqualsInIdOrder(
  bubbles: Pick<Puzzle, "numbers" | "operators">,
  order: readonly BubbleId[],
): BubbleId[] {
  const equals = new Map<number | Operator, BubbleId[]>();
  for (const id of [...order].sort((a, b) => a - b)) {
    const value = bubbleValue(bubbles, id);
    equals.set(value, [...(equals.get(value) ?? []), id]);
  }
  return order.map((id) => equals.get(bubbleValue(bubbles, id))!.shift()!);
}

function drawCandidate(
  { sets: count, capacity }: RefillingKind,
  target: number,
  random: RandomSource,
  drawing: SetDrawing,
): Candidate | undefined {
  const formulas = drawing
    .operators(count, target, random)
    .map((operator) => drawing.formula(target, operator, random));
  const bubbles = {
    numbers: formulas
      .flatMap(({ large, small }) => [large, small])
      .sort((a, b) => a - b),
    operators: OPERATORS.map(
      (operator) => formulas.filter((f) => f.operator === operator).length,
    ) as unknown as OperatorCounts,
  };
  let sets: readonly Move[];
  if (drawing.order) {
    const inOrder = drawing.order(fullPool(bubbles), target, random);
    if (!inOrder) return undefined;
    sets = takeInTurn(bubbles, [], inOrder)!;
  } else {
    sets = shuffled(takeInTurn(bubbles, [], formulas)!, random);
  }
  const order = drawOrder(sets, capacity, random);
  return {
    target,
    ...bubbles,
    refill: { capacity, order: withEqualsInIdOrder(bubbles, order) },
  };
}

export interface FirstMoves {
  /** Different sets on the board that make the target. */
  readonly formulas: number;
  /** How many of them leave a dead board. */
  readonly traps: number;
}

/**
 * How open the first move is. On a board without a queue it counts the same
 * as c1's measureOpening.
 */
export function measureFirstMoves(
  board: RefillingSet,
  target: number,
): FirstMoves {
  const moves = openMoves(board, [], target);
  return {
    formulas: moves.length,
    traps: moves.filter((move) => !isBoardClearable(board, [move], target))
      .length,
  };
}

/**
 * Steps 4 to 6 of DESIGN.md 14.1. Almost every candidate has one target
 * only, so that is asked last.
 */
function isSound(kind: RefillingKind, candidate: Candidate): boolean {
  const { target } = candidate;
  // Taking off a whole clear, this is also the check that there is one.
  if (!boardSolvableByTechniques(candidate, target, C2_TECHNIQUES)) {
    return false;
  }
  const { formulas, traps } = measureFirstMoves(candidate, target);
  return (
    traps * 100 >= formulas * kind.minTrapPercent &&
    traps * 100 <= formulas * kind.maxTrapPercent &&
    clearableTargets(fullPool(candidate)).join() === String(target)
  );
}

/** The target is drawn once and kept through the tries, as in c1. */
export function generateRefilling(
  generatorVersion: string,
  difficulty: Difficulty,
  kind: RefillingKind,
  seed: string,
  drawing: SetDrawing = C1_DRAWING,
): Puzzle {
  const name = `${generatorVersion}:${difficulty}`;
  const target = drawing.target(
    createWideSeededRandom(`${name}:target:${seed}`),
  );
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
    const random = createWideSeededRandom(`${name}:${attempt}:${seed}`);
    const candidate = drawCandidate(kind, target, random, drawing);
    if (!candidate || !isSound(kind, candidate)) continue;
    return { generatorVersion, difficulty, seed, ...candidate };
  }
  throw new Error(`No ${difficulty} board within ${MAX_ATTEMPTS} attempts.`);
}
