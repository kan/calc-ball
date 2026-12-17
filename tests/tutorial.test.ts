import { describe, expect, it } from "vitest";
import { hasValidBubbles } from "../src/core/model";
import {
  isCleared,
  isDead,
  judge,
  newBoard,
  redo,
  remaining,
  takeOff,
  undo,
} from "../src/core/play";
import { bubblesFor } from "../src/core/rules";
import {
  TUTORIAL_PUZZLE,
  TUTORIAL_STEPS,
  canChoose,
  rememberTutorial,
  shouldShowTutorial,
} from "../src/core/tutorial";
import { MemoryStorage } from "./helpers";

describe("the lesson", () => {
  it("clears its board, each step on the board the last one left", () => {
    expect(hasValidBubbles(TUTORIAL_PUZZLE)).toBe(true);
    let board = newBoard("normal");
    for (const step of TUTORIAL_STEPS) {
      if (step.action === "undo") board = undo(board);
      else if (step.action === "redo") board = redo(board);
      else {
        const ids = remaining(TUTORIAL_PUZZLE, board);
        const move = bubblesFor(TUTORIAL_PUZZLE, ids, step.formula)!;
        expect(move.every((id) => canChoose(step, id))).toBe(true);
        expect(judge(TUTORIAL_PUZZLE, board, move).matches).toBe(true);
        board = takeOff(board, move);
      }
      expect(isDead(TUTORIAL_PUZZLE, board)).toBe(false);
    }
    expect(isCleared(TUTORIAL_PUZZLE, board)).toBe(true);
  });

  it("lets only the step's own bubbles be chosen", () => {
    const [add, , back] = TUTORIAL_STEPS;
    const values = [0, 1, 2, 3, 4, 5, 6, 7].filter((id) => canChoose(add, id));
    expect(values.map((id) => TUTORIAL_PUZZLE.numbers[id])).toEqual([3, 3, 7]);
    expect([8, 9, 10, 11].filter((id) => canChoose(add, id))).toEqual([8]);
    expect(canChoose(back, 0)).toBe(false);
  });
});

it("comes by itself until it was seen or called off", () => {
  const storage = new MemoryStorage();
  expect(shouldShowTutorial(storage)).toBe(true);
  rememberTutorial(storage);
  expect(shouldShowTutorial(storage)).toBe(false);
});
