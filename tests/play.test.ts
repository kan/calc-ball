import { describe, expect, it } from "vitest";
import {
  aimedTarget,
  isCleared,
  isDead,
  isStuck,
  judge,
  newBoard,
  provisionalTarget,
  redo,
  restart,
  reveal,
  undo,
} from "../src/core/play";
import { handMade, moveFor, played } from "./helpers";

/** Target 10: 7 + 3, 13 − 3, 40 ÷ 4, 5 × 2. */
const puzzle = handMade(10, [7, 3, 13, 3, 40, 4, 5, 2], [1, 1, 1, 1]);
const all = [
  [7, "+", 3],
  [13, "−", 3],
  [40, "÷", 4],
  [5, "×", 2],
] as const;

describe("the normal mode", () => {
  it("takes a formula whose answer is the target", () => {
    const board = newBoard("normal");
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
    expect(undo(newBoard("normal")).moves).toEqual([]);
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

  it("calls neither a cleared board nor the start so", () => {
    expect(isDead(trap, newBoard("normal"))).toBe(false);
    expect(isStuck(trap, newBoard("normal"))).toBe(false);
    expect(isStuck(puzzle, played(puzzle, all))).toBe(false);
    expect(isDead(puzzle, played(puzzle, all))).toBe(false);
  });
});

describe("the provisional mode (DESIGN.md chapter 13)", () => {
  const start = newBoard("provisional");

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
    const board = played(puzzle, [[7, "+", 2]], "provisional");
    expect(provisionalTarget(puzzle, board)).toBe(9);
    expect(aimedTarget(puzzle, board)).toBe(9);
    expect(isDead(puzzle, board)).toBe(true);
  });

  it("drops the provisional target at the start, and redo brings it back", () => {
    const board = played(puzzle, [[7, "+", 2]], "provisional");
    for (const back of [undo(board), restart(board)]) {
      expect(provisionalTarget(puzzle, back)).toBeUndefined();
      expect(provisionalTarget(puzzle, redo(back))).toBe(9);
    }
  });

  it("shows the answer only when asked, from the start", () => {
    const board = reveal(played(puzzle, [[7, "+", 2]], "provisional"));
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
