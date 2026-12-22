/**
 * The arithmetic and what is left on the board (DESIGN.md chapter 4). Every
 * judgement about formulas is made here, for the screens as well.
 */
import {
  type BubbleId,
  type BubbleSet,
  type Move,
  type Operator,
  OPERATORS,
  MAX_NUMBER,
  REFILL_SIZE,
  type RefillingSet,
  bubbleCount,
  isNumberBubble,
  operatorOf,
} from "./model";

/**
 * The answer, always taking the larger number first; the order the numbers
 * were chosen in does not matter. Undefined for a division that leaves a
 * remainder, which is no formula at all.
 */
export function calculate(
  a: number,
  operator: Operator,
  b: number,
): number | undefined {
  const large = Math.max(a, b);
  const small = Math.min(a, b);
  switch (operator) {
    case "+":
      return large + small;
    case "−":
      return large - small;
    case "×":
      return large * small;
    case "÷":
      return large % small === 0 ? large / small : undefined;
  }
}

/** Two number bubbles with the larger number first, ties by id. */
export function largerFirst(
  { numbers }: BubbleSet,
  a: BubbleId,
  b: BubbleId,
): readonly [BubbleId, BubbleId] {
  const aFirst = numbers[a] === numbers[b] ? a < b : numbers[a] > numbers[b];
  return aFirst ? [a, b] : [b, a];
}

/** The three bubbles as a move, in the contract's order. */
export function toMove(
  bubbles: BubbleSet,
  a: BubbleId,
  operator: BubbleId,
  b: BubbleId,
): Move {
  const [large, small] = largerFirst(bubbles, a, b);
  return [large, operator, small];
}

export function moveAnswer(bubbles: BubbleSet, move: Move): number | undefined {
  const [large, operator, small] = move;
  return calculate(
    bubbles.numbers[large],
    operatorOf(bubbles, operator),
    bubbles.numbers[small],
  );
}

/** Whether a move names three bubbles of the board in the contract's order. */
export function isWellFormedMove(
  bubbles: BubbleSet,
  move: readonly number[],
): move is Move {
  if (move.length !== 3) return false;
  const total = bubbleCount(bubbles);
  if (!move.every((id) => Number.isInteger(id) && id >= 0 && id < total)) {
    return false;
  }
  const [large, operator, small] = move;
  return (
    isNumberBubble(bubbles, large) &&
    isNumberBubble(bubbles, small) &&
    !isNumberBubble(bubbles, operator) &&
    large !== small &&
    largerFirst(bubbles, large, small)[0] === large
  );
}

/**
 * Whether the sets can be taken off one after another, each once its bubbles
 * are out, all with the target as their answer. Bubbles may be left over.
 */
export function movesFit(
  bubbles: RefillingSet,
  moves: readonly (readonly number[])[],
  target: number,
): boolean {
  const used = new Set<number>();
  for (const [index, move] of moves.entries()) {
    if (!isWellFormedMove(bubbles, move)) return false;
    if (moveAnswer(bubbles, move) !== target) return false;
    const waiting = waitingBubbles(bubbles, index);
    for (const id of move) {
      if (used.has(id) || waiting.includes(id)) return false;
      used.add(id);
    }
  }
  return true;
}

/**
 * The bubbles in the queue once so many sets are off, the next first. Which
 * sets they were makes no difference (DESIGN.md 3.1).
 */
export function waitingBubbles(
  { refill }: RefillingSet,
  setsOff: number,
): readonly BubbleId[] {
  return refill
    ? refill.order.slice(refill.capacity + setsOff * REFILL_SIZE)
    : [];
}

/** The bubbles on the board, those that can be chosen, in id order. */
export function openBubbles(
  bubbles: RefillingSet,
  moves: readonly Move[],
): BubbleId[] {
  const waiting = new Set(waitingBubbles(bubbles, moves.length));
  return remainingBubbles(bubbles, moves).filter((id) => !waiting.has(id));
}

/** The bubbles not yet taken off, on the board or waiting, in id order. */
export function remainingBubbles(
  bubbles: BubbleSet,
  moves: readonly Move[],
): BubbleId[] {
  const gone = new Set<BubbleId>(moves.flat());
  const total = bubbleCount(bubbles);
  const left: BubbleId[] = [];
  // A plain loop: making a board spends much of its time here.
  for (let id = 0; id < total; id += 1) if (!gone.has(id)) left.push(id);
  return left;
}

/**
 * What is left as values only: equal bubbles are interchangeable, so the
 * solver, the techniques and the generator all think in values.
 */
export interface Pool {
  /** How many of each value; the index is the value. */
  readonly numbers: readonly number[];
  /** In the order of OPERATORS. */
  readonly operators: readonly number[];
}

export function poolOf(bubbles: BubbleSet, ids: readonly BubbleId[]): Pool {
  const numbers = new Array<number>(MAX_NUMBER + 1).fill(0);
  const operators = new Array<number>(OPERATORS.length).fill(0);
  for (const id of ids) {
    if (isNumberBubble(bubbles, id)) numbers[bubbles.numbers[id]] += 1;
    else operators[OPERATORS.indexOf(operatorOf(bubbles, id))] += 1;
  }
  return { numbers, operators };
}

/** The whole board, before any set is taken off. */
export function fullPool(bubbles: BubbleSet): Pool {
  return poolOf(bubbles, remainingBubbles(bubbles, []));
}

/** A formula as values: `large operator small`. */
export interface Formula {
  readonly large: number;
  readonly operator: Operator;
  readonly small: number;
}

/** What a set says, as values. */
export function formulaOf(
  bubbles: BubbleSet,
  [large, operator, small]: Move,
): Formula {
  return {
    large: bubbles.numbers[large],
    operator: operatorOf(bubbles, operator),
    small: bubbles.numbers[small],
  };
}

/** Whether the pool still holds the formula's three bubbles. */
function holds(pool: Pool, large: number, small: number): boolean {
  return (
    pool.numbers[large] > 0 && pool.numbers[small] > (large === small ? 1 : 0)
  );
}

/** Every different formula with the target as its answer. */
export function formulasFor(pool: Pool, target: number): Formula[] {
  const found: Formula[] = [];
  for (let large = MAX_NUMBER; large >= 1; large -= 1) {
    if (pool.numbers[large] === 0) continue;
    for (const [index, operator] of OPERATORS.entries()) {
      if (pool.operators[index] === 0) continue;
      const small = partnerOfLarger(large, operator, target);
      if (small !== undefined && holds(pool, large, small)) {
        found.push({ large, operator, small });
      }
    }
  }
  return found;
}

/**
 * The sets on the board that make the target, one for each formula: equal
 * bubbles are alike.
 */
export function openMoves(
  board: RefillingSet,
  moves: readonly Move[],
  target: number,
): Move[] {
  const open = openBubbles(board, moves);
  return formulasFor(poolOf(board, open), target).map((formula) =>
    bubblesFor(board, open, formula)!,
  );
}

/** The smaller number that makes the target with `large`, if there is one. */
export function partnerOfLarger(
  large: number,
  operator: Operator,
  target: number,
): number | undefined {
  const small = {
    "+": target - large,
    "−": large - target,
    "×": target / large,
    "÷": large / target,
  }[operator];
  return Number.isInteger(small) && small >= 1 && small <= large
    ? small
    : undefined;
}

/** The pool without the formula's bubbles. */
export function without(pool: Pool, formula: Formula): Pool {
  const numbers = [...pool.numbers];
  const operators = [...pool.operators];
  numbers[formula.large] -= 1;
  numbers[formula.small] -= 1;
  operators[OPERATORS.indexOf(formula.operator)] -= 1;
  return { numbers, operators };
}

/** The bubbles that make the formula: the lowest ids of each value. */
export function bubblesFor(
  bubbles: BubbleSet,
  ids: readonly BubbleId[],
  formula: Formula,
): Move | undefined {
  const large = ids.find(
    (id) =>
      isNumberBubble(bubbles, id) && bubbles.numbers[id] === formula.large,
  );
  const small = ids.find(
    (id) =>
      id !== large &&
      isNumberBubble(bubbles, id) &&
      bubbles.numbers[id] === formula.small,
  );
  const operator = ids.find(
    (id) =>
      !isNumberBubble(bubbles, id) &&
      operatorOf(bubbles, id) === formula.operator,
  );
  return large === undefined || small === undefined || operator === undefined
    ? undefined
    : toMove(bubbles, large, operator, small);
}
