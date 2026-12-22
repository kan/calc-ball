/**
 * Whether a long board (src/core/lab/long-puzzle.ts) can still be cleared,
 * searched without knowing how it was made. Unlike src/core/solver.ts the
 * order matters: a bubble in the queue cannot be used yet.
 *
 * The search is cut by a count of steps, never by time, and then answers
 * `unknown`. A board the values alone cannot clear is given up at once.
 */
import { type Move } from "../model";
import { bubblesFor, formulasFor, poolOf } from "../rules";
import { isClearable, solve } from "../solver";
import {
  type LongPuzzle,
  isLongCleared,
  openIds,
  remainingIds,
} from "./long-puzzle";

export type LongSolution =
  | { readonly kind: "clear"; readonly moves: readonly Move[] }
  | { readonly kind: "dead" }
  | { readonly kind: "unknown" };

export const DEFAULT_BUDGET = 20_000;

class OutOfBudget extends Error {}

/** The sets that clear the board from here, in order. */
export function solveLong(
  long: LongPuzzle,
  moves: readonly Move[],
  budget = DEFAULT_BUDGET,
): LongSolution {
  const { puzzle } = long;
  const { target } = puzzle;
  const dead = new Set<string>();
  let steps = 0;

  /**
   * A quick way to a clear: the sets that clear the values, each taken off
   * as soon as its bubbles are out. Most boards that can be cleared give way
   * to this; the search is left for the rest.
   */
  function greedy(played: readonly Move[]): readonly Move[] | undefined {
    const formulas = solve(poolOf(puzzle, remainingIds(long, played)), target);
    if (!formulas) return undefined;
    const rest = [...formulas];
    let path = played;
    while (rest.length > 0) {
      const open = openIds(long, path);
      const index = rest.findIndex((f) => bubblesFor(puzzle, open, f));
      if (index < 0) return undefined;
      const [formula] = rest.splice(index, 1);
      path = [...path, bubblesFor(puzzle, open, formula)!];
    }
    return path;
  }

  /** Bubbles of one value on the board are alike, so one of them is tried. */
  function search(played: readonly Move[]): readonly Move[] | undefined {
    if (isLongCleared(long, played)) return played;
    steps += 1;
    if (steps > budget) throw new OutOfBudget();
    const left = remainingIds(long, played);
    const state = left.join();
    if (dead.has(state)) return undefined;
    if (isClearable(poolOf(puzzle, left), target)) {
      const quick = greedy(played);
      if (quick) return quick;
      const open = openIds(long, played);
      for (const formula of formulasFor(poolOf(puzzle, open), target)) {
        const move = bubblesFor(puzzle, open, formula);
        const path = move && search([...played, move]);
        if (path) return path;
      }
    }
    dead.add(state);
    return undefined;
  }

  try {
    const path = search(moves);
    return path
      ? { kind: "clear", moves: path.slice(moves.length) }
      : { kind: "dead" };
  } catch (error) {
    if (error instanceof OutOfBudget) return { kind: "unknown" };
    throw error;
  }
}

export type LongHint =
  /** A set that keeps the board clearable. */
  | { readonly kind: "move"; readonly move: Move }
  /** The board can no longer be cleared: put back this many sets. */
  | { readonly kind: "back"; readonly count: number }
  | { readonly kind: "unknown" };

export function longHint(
  long: LongPuzzle,
  moves: readonly Move[],
  budget = DEFAULT_BUDGET,
): LongHint {
  const now = solveLong(long, moves, budget);
  if (now.kind === "clear") return { kind: "move", move: now.moves[0] };
  if (now.kind === "unknown") return now;
  for (let count = 1; count <= moves.length; count += 1) {
    const back = solveLong(long, moves.slice(0, moves.length - count), budget);
    if (back.kind === "clear") return { kind: "back", count };
    if (back.kind === "unknown") return back;
  }
  return { kind: "unknown" };
}
