/**
 * One board in play: the sets taken off, what can be taken back, and which
 * target the player aims at (DESIGN.md chapters 4, 6 and 13).
 */
import { hidesTarget } from "./generator";
import { type BubbleId, type Move, type Puzzle } from "./model";
import {
  moveAnswer,
  openBubbles,
  openMoves,
  remainingBubbles,
  waitingBubbles,
} from "./rules";
import { isBoardClearable } from "./solver";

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
  return !board.revealed && hidesTarget(puzzle);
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

/** Every bubble not yet taken off, on the board or waiting. */
export function remaining(puzzle: Puzzle, board: PlayBoard): BubbleId[] {
  return remainingBubbles(puzzle, board.moves);
}

/** The bubbles that can be chosen now. */
export function open(puzzle: Puzzle, board: PlayBoard): BubbleId[] {
  return openBubbles(puzzle, board.moves);
}

/** 控え: the bubbles still to come out, the next first (DESIGN.md 3.1). */
export function waiting(puzzle: Puzzle, board: PlayBoard): readonly BubbleId[] {
  return waitingBubbles(puzzle, board.moves.length);
}

export function isCleared(puzzle: Puzzle, board: PlayBoard): boolean {
  return board.moves.length * 2 === puzzle.numbers.length;
}

/**
 * stuck: no formula on the board makes the target (DESIGN.md 6.1). Waiting
 * bubbles do not count: they come out only for a set taken off.
 */
export function isStuck(puzzle: Puzzle, board: PlayBoard): boolean {
  const target = aimedTarget(puzzle, board);
  return (
    target !== undefined &&
    !isCleared(puzzle, board) &&
    openMoves(puzzle, board.moves, target).length === 0
  );
}

/**
 * dead board: it can no longer be cleared with the target aimed at, though
 * formulas may be left (DESIGN.md 6.2). Only a hint may tell the player
 * before the board is stuck.
 */
export function isDead(puzzle: Puzzle, board: PlayBoard): boolean {
  const target = aimedTarget(puzzle, board);
  return target !== undefined && !isBoardClearable(puzzle, board.moves, target);
}

/**
 * On a dead board, how many sets to put back until it can be cleared again:
 * the last of them is the mistake. All of them where the target aimed at is
 * wrong.
 */
export function setsSinceMistake(puzzle: Puzzle, board: PlayBoard): number {
  let count = 1;
  while (count < board.moves.length && isDead(puzzle, undo(board, count))) {
    count += 1;
  }
  return count;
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
