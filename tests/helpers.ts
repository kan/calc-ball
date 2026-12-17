import { type Move, type Operator, type Puzzle } from "../src/core/model";
import { type PlayBoard, newBoard, takeOff } from "../src/core/play";
import { bubblesFor, remainingBubbles } from "../src/core/rules";
import { type KeyValueStorage } from "../src/core/storage";

/** A Map-backed stand-in for localStorage. */
export class MemoryStorage implements KeyValueStorage {
  readonly items = new Map<string, string>();
  getItem(key: string): string | null {
    return this.items.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.items.set(key, value);
  }
}

/** A board written out by hand; not necessarily a fair one. */
export function handMade(
  target: number,
  numbers: number[],
  operators: [number, number, number, number],
): Puzzle {
  return {
    generatorVersion: "c1",
    difficulty: "easy",
    seed: "hand",
    target,
    numbers: [...numbers].sort((a, b) => a - b),
    operators,
  };
}

/** The same board as 上級, which hides the target. */
export function hidden(puzzle: Puzzle): Puzzle {
  return { ...puzzle, difficulty: "hard" };
}

export type Written = readonly [large: number, Operator, small: number];

/** The formula's bubbles among those left. */
export function moveFor(
  puzzle: Puzzle,
  moves: readonly Move[],
  [large, operator, small]: Written,
): Move {
  const ids = remainingBubbles(puzzle, moves);
  const move = bubblesFor(puzzle, ids, { large, operator, small });
  if (!move) throw new Error(`No bubbles for ${large} ${operator} ${small}`);
  return move;
}

/** A board with the formulas taken off in order. */
export function played(
  puzzle: Puzzle,
  formulas: readonly Written[],
): PlayBoard {
  return formulas.reduce(
    (board, formula) => takeOff(board, moveFor(puzzle, board.moves, formula)),
    newBoard(),
  );
}

/** Clears, but every number and operator has two uses: nothing is decided. */
export const UNDECIDED = handMade(
  6,
  [1, 2, 2, 3, 3, 3, 3, 3, 4, 4, 6, 6, 12, 18, 24, 24],
  [1, 1, 3, 3],
);

export const PLAY_ID = "01234567-89ab-4cde-8f01-23456789abcd";
