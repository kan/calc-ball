/**
 * One board in play: the sets taken off, what can be taken back, and which
 * target the player aims at (DESIGN.md chapters 4, 6 and 13).
 */
import { type BubbleId, type Move, type Puzzle, hidesTarget } from "./model";
import {
  type Pool,
  formulasFor,
  moveAnswer,
  poolOf,
  remainingBubbles,
} from "./rules";
import { isClearable } from "./solver";

export interface PlayBoard {
  /** 答えを見る was used: from then on the true target is shown. */
  readonly revealed: boolean;
  readonly moves: readonly Move[];
  /** The next one to redo is the last. */
  readonly redo: readonly Move[];
}

export function newBoard(): PlayBoard {
  return { revealed: false, moves: [], redo: [] };
}

/** Whether the true target is hidden from the player. */
export function isTargetHidden(puzzle: Puzzle, board: PlayBoard): boolean {
  return hidesTarget(puzzle.difficulty) && !board.revealed;
}

/**
 * The answer of the first set, while the true target is hidden. Kept apart
 * from the true target: the two may differ until the board is cleared.
 */
export function provisionalTarget(
  puzzle: Puzzle,
  board: PlayBoard,
): number | undefined {
  if (!isTargetHidden(puzzle, board) || board.moves.length === 0) {
    return undefined;
  }
  return moveAnswer(puzzle, board.moves[0]);
}

/**
 * The target the next set has to make; undefined while it is hidden and the
 * first set is still to decide it.
 */
export function aimedTarget(
  puzzle: Puzzle,
  board: PlayBoard,
): number | undefined {
  return isTargetHidden(puzzle, board)
    ? provisionalTarget(puzzle, board)
    : puzzle.target;
}

export interface Judgement {
  readonly matches: boolean;
  /** Undefined for a division that leaves a remainder. */
  readonly answer: number | undefined;
}

export function judge(puzzle: Puzzle, board: PlayBoard, move: Move): Judgement {
  const answer = moveAnswer(puzzle, move);
  const target = aimedTarget(puzzle, board);
  const matches =
    answer !== undefined &&
    (target === undefined ? answer >= 1 : answer === target);
  return { matches, answer };
}

export function remaining(puzzle: Puzzle, board: PlayBoard): BubbleId[] {
  return remainingBubbles(puzzle, board.moves);
}

export function remainingPool(puzzle: Puzzle, board: PlayBoard): Pool {
  return poolOf(puzzle, remaining(puzzle, board));
}

export function isCleared(puzzle: Puzzle, board: PlayBoard): boolean {
  return board.moves.length * 2 === puzzle.numbers.length;
}

/** stuck: no formula left makes the target (DESIGN.md 6.1). */
export function isStuck(puzzle: Puzzle, board: PlayBoard): boolean {
  const target = aimedTarget(puzzle, board);
  return (
    target !== undefined &&
    !isCleared(puzzle, board) &&
    formulasFor(remainingPool(puzzle, board), target).length === 0
  );
}

/**
 * dead board: it can no longer be cleared with the target aimed at, though
 * formulas may be left (DESIGN.md 6.2). Only a hint may tell the player.
 */
export function isDead(puzzle: Puzzle, board: PlayBoard): boolean {
  const target = aimedTarget(puzzle, board);
  return (
    target !== undefined && !isClearable(remainingPool(puzzle, board), target)
  );
}

// --- changes ----------------------------------------------------------------

/** Takes a set off; the caller has judged it. */
export function takeOff(board: PlayBoard, move: Move): PlayBoard {
  return { ...board, moves: [...board.moves, move], redo: [] };
}

/** Puts back the latest sets, one by default. */
export function undo(board: PlayBoard, count = 1): PlayBoard {
  const kept = Math.max(0, board.moves.length - count);
  const back = board.moves.slice(kept).reverse();
  return {
    ...board,
    moves: board.moves.slice(0, kept),
    redo: [...board.redo, ...back],
  };
}

export function redo(board: PlayBoard): PlayBoard {
  if (board.redo.length === 0) return board;
  return {
    ...board,
    moves: [...board.moves, board.redo[board.redo.length - 1]],
    redo: board.redo.slice(0, -1),
  };
}

/**
 * 最初から and 推理し直す: every set goes back, and can be redone. With the
 * sets goes the provisional target, if there was one.
 */
export function restart(board: PlayBoard): PlayBoard {
  return undo(board, board.moves.length);
}

/**
 * 答えを見る: the same board from the start, with the true target shown.
 * The sets taken off aimed at another number, so they cannot be redone.
 */
export function reveal(board: PlayBoard): PlayBoard {
  return { ...board, revealed: true, moves: [], redo: [] };
}
