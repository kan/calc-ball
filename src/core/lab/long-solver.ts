/**
 * Whether a long board (src/core/lab/long-puzzle.ts) can still be cleared,
 * searched without knowing how it was made. Unlike src/core/solver.ts the
 * order matters: a bubble under a pile or in the queue cannot be used yet.
 *
 * The search is cut by a count of steps, never by time, and then answers
 * `unknown`. A board the values alone cannot clear is given up at once.
 */
import {
  type BubbleId,
  type Move,
  OPERATORS,
  isNumberBubble,
  operatorOf,
} from "../model";
import {
  type Formula,
  bubblesFor,
  formulasFor,
  partnerOfLarger,
  poolOf,
} from "../rules";
import { isClearable, solve } from "../solver";
import { type LongPuzzle, goneOf, isOpen, pileOf } from "./long-puzzle";

export type LongSolution =
  | { readonly kind: "clear"; readonly moves: readonly Move[] }
  | { readonly kind: "dead" }
  | { readonly kind: "unknown" };

export const DEFAULT_BUDGET = 200_000;
/** Steps for one look at the piles apart from the order. */
const APART_BUDGET = 2_000;

class OutOfBudget extends Error {}
/** The whole search ran out, inside a look at the piles. */
class OutOfSteps extends OutOfBudget {}

/** The sets that clear the board from here, in order. */
export function solveLong(
  long: LongPuzzle,
  moves: readonly Move[],
  budget = DEFAULT_BUDGET,
): LongSolution {
  const { puzzle, layout } = long;
  const { target } = puzzle;
  const total = puzzle.numbers.length * 1.5;
  const gone = goneOf(moves);
  const path: Move[] = [];
  const dead = new Set<string>();
  let steps = 0;

  /** Whether nothing lies under the bubble: then equal ones are alike. */
  function bare(id: BubbleId): boolean {
    if (layout.kind === "refill") return true;
    const pile = layout.piles[pileOf(long, id)!];
    for (let d = pile.length - 1; pile[d] !== id; d -= 1) {
      if (!gone.has(pile[d])) return false;
    }
    return true;
  }

  /** The bubbles gone, as bits: the key of a board seen before. */
  const bits = new Uint32Array(Math.ceil(total / 32));
  function take(move: Move): void {
    for (const id of move) {
      gone.add(id);
      bits[id >> 5] |= 1 << (id & 31);
    }
  }
  function putBack(move: Move): void {
    for (const id of move) {
      gone.delete(id);
      bits[id >> 5] &= ~(1 << (id & 31));
    }
  }
  for (const id of gone) bits[id >> 5] |= 1 << (id & 31);

  /** The ids worth trying for a value: every covering one, one bare one. */
  function choices(ids: readonly BubbleId[]): BubbleId[] {
    const picked: BubbleId[] = [];
    let bareTaken = false;
    for (const id of ids) {
      if (bare(id)) {
        if (bareTaken) continue;
        bareTaken = true;
      }
      picked.push(id);
    }
    return picked;
  }

  function openNow(): Set<BubbleId> {
    const open = new Set<BubbleId>();
    for (let id = 0; id < total; id += 1) {
      if (isOpen(layout, gone, id)) open.add(id);
    }
    return open;
  }

  function candidates(openSet: ReadonlySet<BubbleId>): Move[] {
    const open = [...openSet];
    const numbersOf = (value: number) =>
      open.filter(
        (id) => isNumberBubble(puzzle, id) && puzzle.numbers[id] === value,
      );
    const found: Move[] = [];
    for (const formula of formulasFor(poolOf(puzzle, open), target)) {
      const operators = choices(
        open.filter(
          (id) =>
            !isNumberBubble(puzzle, id) &&
            operatorOf(puzzle, id) === formula.operator,
        ),
      );
      const larges = choices(numbersOf(formula.large));
      for (const large of larges) {
        const smalls = choices(
          numbersOf(formula.small).filter((id) => id !== large),
        );
        for (const small of smalls) {
          for (const operator of operators) {
            found.push([large, operator, small]);
          }
        }
      }
    }
    // Digging first: a set that frees others opens more of the board.
    const covering = (move: Move) => move.filter((id) => !bare(id)).length;
    return found.sort((a, b) => covering(b) - covering(a));
  }

  /**
   * A quick way to a clear: the sets that clear the values, taken off in an
   * order that works, if one is found greedily. Most boards that can be
   * cleared give way to this; the search is left for the rest.
   */
  function greedy(): boolean {
    const left: BubbleId[] = [];
    for (let id = 0; id < total; id += 1) if (!gone.has(id)) left.push(id);
    const formulas = solve(poolOf(puzzle, left), target);
    if (!formulas) return false;
    const taken: Move[] = [];
    let rest = [...formulas];
    while (rest.length > 0) {
      const open = openNow();
      const index = rest.findIndex(
        (formula) => bubblesFor(puzzle, [...open], formula) !== undefined,
      );
      if (index < 0) break;
      const move = digging(open, rest[index]);
      take(move);
      taken.push(move);
      rest = rest.filter((_, i) => i !== index);
    }
    if (rest.length === 0) {
      path.push(...taken);
      return true;
    }
    for (const move of taken) putBack(move);
    return false;
  }

  /** The formula's bubbles among the open ones, those covering others first. */
  function digging(open: ReadonlySet<BubbleId>, formula: Formula): Move {
    const ids = [...open].sort((a, b) => Number(bare(a)) - Number(bare(b)));
    return bubblesFor(puzzle, ids, formula)!;
  }

  /**
   * Whether the bubbles left could be cleared if the order did not matter,
   * but two bubbles of one pile still never meet in a set: one of them is
   * always under the other. Stronger than the values alone. Gives the sets
   * found, undefined if there are none, or `maybe` when given up after some
   * steps.
   */
  const apartDead = new Set<string>();
  function clearableApart(): readonly Move[] | undefined | "maybe" {
    if (layout.kind !== "stack") return "maybe";
    let tries = 0;
    const plan: Move[] = [];
    const pileOfId = (id: BubbleId) => pileOf(long, id)!;
    function apart(): boolean {
      let large = -1;
      for (let id = 0; id < puzzle.numbers.length; id += 1) {
        if (
          !gone.has(id) &&
          (large < 0 || puzzle.numbers[id] > puzzle.numbers[large])
        )
          large = id;
      }
      if (large < 0) return true;
      tries += 1;
      steps += 1;
      if (steps > budget) throw new OutOfSteps();
      if (tries > APART_BUDGET) throw new OutOfBudget();
      const state = bits.join();
      if (apartDead.has(state)) return false;
      const value = puzzle.numbers[large];
      for (const operator of OPERATORS) {
        const smallValue = partnerOfLarger(value, operator, target);
        if (smallValue === undefined) continue;
        const usedPiles = new Set<number>([pileOfId(large)]);
        const smalls = new Map<number, BubbleId>();
        for (let id = 0; id < puzzle.numbers.length; id += 1) {
          if (id === large || gone.has(id) || puzzle.numbers[id] !== smallValue)
            continue;
          if (usedPiles.has(pileOfId(id)) || smalls.has(pileOfId(id))) continue;
          smalls.set(pileOfId(id), id);
        }
        for (const small of smalls.values()) {
          const operators = new Map<number, BubbleId>();
          for (let id = puzzle.numbers.length; id < total; id += 1) {
            if (gone.has(id) || operatorOf(puzzle, id) !== operator) continue;
            const p = pileOfId(id);
            if (
              p === pileOfId(large) ||
              p === pileOfId(small) ||
              operators.has(p)
            )
              continue;
            operators.set(p, id);
          }
          for (const op of operators.values()) {
            const move: Move = [large, op, small];
            take(move);
            plan.push(move);
            let cleared: boolean;
            try {
              cleared = apart();
            } finally {
              putBack(move);
            }
            if (cleared) return true;
            plan.pop();
          }
        }
      }
      apartDead.add(state);
      return false;
    }
    try {
      return apart() ? plan : undefined;
    } catch (error) {
      if (error instanceof OutOfBudget && !(error instanceof OutOfSteps)) {
        return "maybe";
      }
      throw error;
    }
  }

  /**
   * Takes the sets off in any order that works. Taking a set off only frees
   * others, so this fails only if the sets wait on each other in a ring.
   */
  function schedule(plan: readonly Move[]): boolean {
    const taken: Move[] = [];
    let rest = [...plan];
    while (rest.length > 0) {
      const open = openNow();
      const index = rest.findIndex((move) => move.every((id) => open.has(id)));
      if (index < 0) break;
      take(rest[index]);
      taken.push(rest[index]);
      rest = rest.filter((_, i) => i !== index);
    }
    if (rest.length === 0) {
      path.push(...taken);
      return true;
    }
    for (const move of taken) putBack(move);
    return false;
  }

  function search(): boolean {
    if (gone.size === total) return true;
    steps += 1;
    if (steps > budget) throw new OutOfBudget();
    const state = bits.join();
    if (dead.has(state)) return false;
    const left: BubbleId[] = [];
    for (let id = 0; id < total; id += 1) if (!gone.has(id)) left.push(id);
    if (!isClearable(poolOf(puzzle, left), target)) {
      dead.add(state);
      return false;
    }
    const plan = clearableApart();
    if (plan === undefined) {
      dead.add(state);
      return false;
    }
    if (plan !== "maybe" && schedule(plan)) return true;
    if (greedy()) return true;
    for (const move of candidates(openNow())) {
      take(move);
      path.push(move);
      if (search()) return true;
      path.pop();
      putBack(move);
    }
    dead.add(state);
    return false;
  }

  try {
    return search() ? { kind: "clear", moves: path } : { kind: "dead" };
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
