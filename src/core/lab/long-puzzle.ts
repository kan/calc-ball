/**
 * 試作: 長い問題 (issue #8). More sets on a board while no more bubbles can
 * be chosen at once than today: the board holds so many bubbles, and the
 * rest wait in a queue, seen in order, and come out three at a time as sets
 * go (補充).
 *
 * So which bubbles can be chosen depends only on which are gone and how many
 * sets that was. This is a prototype: it is no part of docs/DESIGN.md, the
 * saved data or the records.
 */
import { type BubbleId, type Move, type Puzzle } from "../model";
import { formulasFor, moveAnswer, poolOf } from "../rules";

export const LAB_VERSION = "lab2";

/** How many bubbles come out for each set taken off. */
export const REFILL = 3;

export interface LongPuzzle {
  /** The target is always shown. */
  readonly puzzle: Puzzle;
  /** Every bubble in the order it comes out; the first `capacity` start out. */
  readonly order: readonly BubbleId[];
  readonly capacity: number;
}

function outCount(long: LongPuzzle, moves: readonly Move[]): number {
  return long.capacity + moves.length * REFILL;
}

function without(ids: readonly BubbleId[], moves: readonly Move[]): BubbleId[] {
  const gone = new Set(moves.flat());
  return ids.filter((id) => !gone.has(id)).sort((a, b) => a - b);
}

/** The bubbles still to take off, on the board or waiting, in id order. */
export function remainingIds(
  long: LongPuzzle,
  moves: readonly Move[],
): BubbleId[] {
  return without(long.order, moves);
}

/** The bubbles that can be chosen now, in id order. */
export function openIds(long: LongPuzzle, moves: readonly Move[]): BubbleId[] {
  return without(long.order.slice(0, outCount(long, moves)), moves);
}

/** The bubbles still waiting in the queue, the next first. */
export function queueNow(long: LongPuzzle, moves: readonly Move[]): BubbleId[] {
  return long.order.slice(outCount(long, moves));
}

/** Whether the set can be taken off now: open bubbles making the target. */
export function canTakeOff(
  long: LongPuzzle,
  moves: readonly Move[],
  move: Move,
): boolean {
  const open = new Set(openIds(long, moves));
  return (
    move.every((id) => open.has(id)) &&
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
