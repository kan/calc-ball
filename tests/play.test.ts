import { describe, expect, it } from "vitest";
import {
  aimedTarget,
  isCleared,
  isDead,
  isStuck,
  judge,
  newBoard,
  open,
  provisionalTarget,
  redo,
  remaining,
  restart,
  reveal,
  setsSinceMistake,
  undo,
  waiting,
} from "../src/core/play";
import { LATE, QUEUED, handMade, hidden, moveFor, played } from "./helpers";

/** Target 10: 7 + 3, 13 − 3, 40 ÷ 4, 5 × 2. */
const shown = handMade(10, [7, 3, 13, 3, 40, 4, 5, 2], [1, 1, 1, 1]);
const puzzle = shown;
const all = [
  [7, "+", 3],
  [13, "−", 3],
  [40, "÷", 4],
  [5, "×", 2],
] as const;

describe("a shown target", () => {
  it("takes a formula whose answer is the target", () => {
    const board = newBoard();
    expect(judge(puzzle, board, moveFor(puzzle, [], [13, "−", 3]))).toEqual({
      matches: true,
      answer: 10,
    });
    expect(judge(puzzle, board, moveFor(puzzle, [], [7, "+", 2]))).toEqual({
      matches: false,
      answer: 9,
    });
    expect(judge(puzzle, board, moveFor(puzzle, [], [13, "÷", 3]))).toEqual({
      matches: false,
      answer: undefined,
    });
  });

  it("is cleared once every bubble is gone", () => {
    expect(isCleared(puzzle, played(puzzle, all.slice(0, 3)))).toBe(false);
    expect(isCleared(puzzle, played(puzzle, all))).toBe(true);
  });

  it("undoes, redoes and starts over", () => {
    const board = played(puzzle, all.slice(0, 3));
    const back = undo(board);
    expect(back.moves).toEqual(board.moves.slice(0, 2));
    expect(redo(back)).toEqual(board);
    expect(undo(undo(board))).toEqual(undo(board, 2));
    const start = restart(board);
    expect(start.moves).toEqual([]);
    expect(redo(redo(redo(start)))).toEqual(board);
    expect(redo(board)).toBe(board);
    expect(undo(newBoard()).moves).toEqual([]);
  });
});

describe("stuck and dead boards (DESIGN.md 6.1, 6.2)", () => {
  // Target 10. 8 + 2 and 5 × 2 clear it; 5 + 5 is not there to be made, but
  // with another 5: 5 + 5 leaves 8, 2, 2 and 15.
  const trap = handMade(10, [8, 2, 5, 2, 15, 5], [1, 1, 1, 0]);

  it("tells a dead board from a stuck one", () => {
    const dead = played(trap, [[5, "+", 5]]);
    // 8 and 2 have lost their +; 12 − 2 is not there either.
    expect(isDead(trap, dead)).toBe(true);
    expect(isStuck(trap, dead)).toBe(true);

    const wide = handMade(10, [8, 2, 5, 2, 15, 5, 13, 3], [1, 2, 1, 0]);
    const board = played(wide, [[5, "+", 5]]);
    expect(isDead(wide, board)).toBe(true);
    // 13 − 3 can still be made.
    expect(isStuck(wide, board)).toBe(false);
  });

  it("counts the sets back to the mistake, and keeps those before it", () => {
    // 8 + 2, 5 × 2, 15 − 5 and 13 − 3 clear it.
    const wide = handMade(10, [8, 2, 5, 2, 15, 5, 13, 3], [1, 2, 1, 0]);
    const late = played(wide, [
      [13, "−", 3],
      [5, "+", 5],
    ]);
    expect(setsSinceMistake(wide, late)).toBe(1);
    const early = played(wide, [
      [5, "+", 5],
      [13, "−", 3],
    ]);
    expect(isStuck(wide, early)).toBe(true);
    expect(setsSinceMistake(wide, early)).toBe(2);
    expect(isDead(wide, undo(early, 2))).toBe(false);
    // The order alone was the mistake.
    expect(setsSinceMistake(LATE, played(LATE, [[13, "−", 3]]))).toBe(1);
  });

  it("calls neither a cleared board nor the start so", () => {
    expect(isDead(trap, newBoard())).toBe(false);
    expect(isStuck(trap, newBoard())).toBe(false);
    expect(isStuck(puzzle, played(puzzle, all))).toBe(false);
    expect(isDead(puzzle, played(puzzle, all))).toBe(false);
  });
});

describe("bubbles that wait (DESIGN.md 3.1)", () => {
  it("brings the next three out for each set, and undo sends them back", () => {
    const start = newBoard();
    expect(open(QUEUED, start)).toEqual([0, 2, 5]);
    expect(waiting(QUEUED, start)).toEqual([3, 1, 4]);
    expect(remaining(QUEUED, start)).toHaveLength(6);
    const board = played(QUEUED, [[5, "×", 2]]);
    expect(open(QUEUED, board)).toEqual([1, 3, 4]);
    expect(waiting(QUEUED, board)).toEqual([]);
    expect(remaining(QUEUED, board)).toEqual([1, 3, 4]);
    expect(waiting(QUEUED, undo(board))).toEqual([3, 1, 4]);
    expect(isCleared(QUEUED, redo(undo(board)))).toBe(false);
    const both = [
      [5, "×", 2],
      [12, "−", 2],
    ] as const;
    expect(isCleared(QUEUED, played(QUEUED, both))).toBe(true);
  });

  it("has every bubble out where nothing waits", () => {
    const board = played(puzzle, all.slice(0, 1));
    expect(open(puzzle, board)).toEqual(remaining(puzzle, board));
    expect(waiting(puzzle, board)).toEqual([]);
  });

  it("is stuck by the board alone, though the queue would help", () => {
    const board = played(LATE, [[13, "−", 3]]);
    expect(isStuck(LATE, board)).toBe(true);
    expect(isStuck({ ...LATE, refill: undefined }, board)).toBe(false);
  });

  it("is dead when only the order keeps it from clearing", () => {
    const board = played(LATE, [[13, "−", 3]]);
    expect(isDead(LATE, newBoard())).toBe(false);
    expect(isDead(LATE, board)).toBe(true);
    expect(isDead({ ...LATE, refill: undefined }, board)).toBe(false);
    expect(isDead(LATE, played(LATE, [[7, "+", 3]]))).toBe(false);
  });
});

describe("a hidden target (DESIGN.md chapter 13)", () => {
  const puzzle = hidden(shown);
  const start = newBoard();

  it("takes any first formula with an answer from 1", () => {
    expect(aimedTarget(puzzle, start)).toBeUndefined();
    const answers = (
      [
        [7, "+", 2],
        [3, "−", 3],
        [13, "÷", 3],
        [3, "÷", 3],
      ] as const
    ).map((formula) => {
      // One 3 is used twice by value: there are two of them.
      return judge(puzzle, start, moveFor(puzzle, [], formula)).matches;
    });
    expect(answers).toEqual([true, false, false, true]);
  });

  it("aims at the first answer from then on", () => {
    const board = played(puzzle, [[7, "+", 2]]);
    expect(provisionalTarget(puzzle, board)).toBe(9);
    expect(aimedTarget(puzzle, board)).toBe(9);
    expect(isDead(puzzle, board)).toBe(true);
  });

  it("drops the provisional target at the start, and redo brings it back", () => {
    const board = played(puzzle, [[7, "+", 2]]);
    for (const back of [undo(board), restart(board)]) {
      expect(provisionalTarget(puzzle, back)).toBeUndefined();
      expect(provisionalTarget(puzzle, redo(back))).toBe(9);
    }
  });

  it("shows the answer only when asked, from the start", () => {
    const board = reveal(played(puzzle, [[7, "+", 2]]));
    expect(board.moves).toEqual([]);
    expect(board.redo).toEqual([]);
    expect(aimedTarget(puzzle, board)).toBe(10);
    expect(provisionalTarget(puzzle, board)).toBeUndefined();
  });

  it("is never stuck before the first set", () => {
    expect(isStuck(puzzle, start)).toBe(false);
    expect(isDead(puzzle, start)).toBe(false);
  });
});
