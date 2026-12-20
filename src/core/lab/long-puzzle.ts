/**
 * 試作: 長い問題 (issue #8). Two ways to give a board more sets while no
 * more bubbles can be chosen at once than today:
 *
 * - 重なり (`stack`): the bubbles lie in piles. Only the top of a pile can be
 *   chosen; the ones under it are seen, and come free as it goes.
 * - 補充 (`refill`): the board holds so many bubbles; the rest wait in a
 *   queue, seen in order, and come out three at a time as sets go.
 *
 * Either way, which bubbles can be chosen depends on the sets taken off so
 * far, and only on how many for 補充. This is a prototype: it is no part of
 * docs/DESIGN.md, the saved data or the records.
 */
import { type BubbleId, type Move, type Puzzle } from "../model";
import { formulasFor, moveAnswer, poolOf } from "../rules";

export const LAB_VERSION = "lab1";

export const LONG_KINDS = ["stack", "refill"] as const;
export type LongKind = (typeof LONG_KINDS)[number];

export interface StackLayout {
  readonly kind: "stack";
  /** Every pile, its top first. */
  readonly piles: readonly (readonly BubbleId[])[];
}

export interface RefillLayout {
  readonly kind: "refill";
  /** Every bubble in the order it comes out; the first `capacity` start out. */
  readonly order: readonly BubbleId[];
  readonly capacity: number;
}

export type LongLayout = StackLayout | RefillLayout;

export interface LongPuzzle {
  /** The target is always shown. */
  readonly puzzle: Puzzle;
  readonly layout: LongLayout;
}

/** Where each bubble is: its pile and depth, or its place in the queue. */
interface Places {
  readonly pile: ReadonlyMap<BubbleId, number>;
  readonly depth: ReadonlyMap<BubbleId, number>;
  readonly index: ReadonlyMap<BubbleId, number>;
}

const placesCache = new WeakMap<LongLayout, Places>();

function placesOf(layout: LongLayout): Places {
  const cached = placesCache.get(layout);
  if (cached) return cached;
  const pile = new Map<BubbleId, number>();
  const depth = new Map<BubbleId, number>();
  const index = new Map<BubbleId, number>();
  if (layout.kind === "stack") {
    layout.piles.forEach((ids, p) =>
      ids.forEach((id, d) => {
        pile.set(id, p);
        depth.set(id, d);
      }),
    );
  } else {
    layout.order.forEach((id, i) => index.set(id, i));
  }
  const places = { pile, depth, index };
  placesCache.set(layout, places);
  return places;
}

/** Whether the bubble can be chosen once the `gone` bubbles are off. */
export function isOpen(
  layout: LongLayout,
  gone: ReadonlySet<BubbleId>,
  id: BubbleId,
): boolean {
  if (gone.has(id)) return false;
  const places = placesOf(layout);
  if (layout.kind === "refill") {
    return places.index.get(id)! < layout.capacity + gone.size;
  }
  const pile = layout.piles[places.pile.get(id)!];
  const depth = places.depth.get(id)!;
  for (let d = 0; d < depth; d += 1) if (!gone.has(pile[d])) return false;
  return true;
}

export function goneOf(moves: readonly Move[]): Set<BubbleId> {
  return new Set(moves.flat());
}

/** Every bubble of the puzzle, in id order. */
function allIds(puzzle: Puzzle): BubbleId[] {
  const total = puzzle.numbers.length * 1.5;
  return Array.from({ length: total }, (_, id) => id);
}

/** The bubbles still to take off, wherever they are. */
export function remainingIds(
  long: LongPuzzle,
  moves: readonly Move[],
): BubbleId[] {
  const gone = goneOf(moves);
  return allIds(long.puzzle).filter((id) => !gone.has(id));
}

/** The bubbles that can be chosen now, in id order. */
export function openIds(long: LongPuzzle, moves: readonly Move[]): BubbleId[] {
  const gone = goneOf(moves);
  return allIds(long.puzzle).filter((id) => isOpen(long.layout, gone, id));
}

/**
 * The piles as they stand: each top that is left, with the bubbles under
 * it, the nearest first. Empty for 補充.
 */
export function pilesNow(
  long: LongPuzzle,
  moves: readonly Move[],
): Map<BubbleId, BubbleId[]> {
  const piles = new Map<BubbleId, BubbleId[]>();
  if (long.layout.kind !== "stack") return piles;
  const gone = goneOf(moves);
  for (const pile of long.layout.piles) {
    const left = pile.filter((id) => !gone.has(id));
    if (left.length > 0) piles.set(left[0], left.slice(1));
  }
  return piles;
}

/** Which pile a bubble belongs to; undefined for 補充. */
export function pileOf(long: LongPuzzle, id: BubbleId): number | undefined {
  return placesOf(long.layout).pile.get(id);
}

/** The bubbles still waiting in the queue, the next first. Empty for 重なり. */
export function queueNow(long: LongPuzzle, moves: readonly Move[]): BubbleId[] {
  const { layout } = long;
  if (layout.kind !== "refill") return [];
  return layout.order.slice(layout.capacity + moves.length * 3);
}

/** Whether the set can be taken off now: open bubbles making the target. */
export function canTakeOff(
  long: LongPuzzle,
  moves: readonly Move[],
  move: Move,
): boolean {
  const gone = goneOf(moves);
  return (
    move.every((id) => isOpen(long.layout, gone, id)) &&
    moveAnswer(long.puzzle, move) === long.puzzle.target
  );
}

export function isLongCleared(
  long: LongPuzzle,
  moves: readonly Move[],
): boolean {
  return moves.length * 2 === long.puzzle.numbers.length;
}

/** stuck: no formula of open bubbles makes the target (DESIGN.md 6.1). */
export function isLongStuck(long: LongPuzzle, moves: readonly Move[]): boolean {
  if (isLongCleared(long, moves)) return false;
  const pool = poolOf(long.puzzle, openIds(long, moves));
  return formulasFor(pool, long.puzzle.target).length === 0;
}
