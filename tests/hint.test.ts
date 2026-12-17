import { describe, expect, it } from "vitest";
import { generatePuzzle } from "../src/core/generator";
import {
  type Hint,
  type HintStage,
  applyHint,
  findHint,
  hintFocus,
  lastStage,
} from "../src/core/hint";
import {
  isCleared,
  isDead,
  newBoard,
  restart,
  takeOff,
  undo,
} from "../src/core/play";
import { hintText, nextHintLabel } from "../src/ui/hint-view";
import { UNDECIDED, handMade, played } from "./helpers";

const puzzle = handMade(10, [7, 3, 13, 3, 40, 4, 5, 2], [1, 1, 1, 1]);

describe("hints on a board that can be cleared", () => {
  it("looks at the large numbers first, then says why, then does it", () => {
    const hint = findHint(puzzle, newBoard("normal"))!;
    expect(hint).toMatchObject({
      kind: "technique",
      technique: { id: "ONLY_PARTNER", number: 40, largeNumber: true },
    });
    const large = puzzle.numbers.indexOf(40);
    expect(hintFocus(puzzle, hint, 1)).toEqual([large]);
    expect(hintFocus(puzzle, hint, 2)).toHaveLength(3);
    expect(hintText(hint, 1, 10)).toContain("40");
    expect(hintText(hint, 1, 10)).not.toContain("40 ÷ 4");
    expect(hintText(hint, 2, 10)).toContain("40 ÷ 4 = 10");
  });

  it("falls back on the solver, without calling it a technique", () => {
    const start = newBoard("normal");
    const hint = findHint(UNDECIDED, start)!;
    if (hint.kind !== "solver") throw new Error(`Unexpected ${hint.kind}`);
    expect(hintText(hint, 1, 6)).toContain("定石だけで決まる組はありません");
    expect(isDead(UNDECIDED, takeOff(start, hint.move))).toBe(false);
  });

  it("clears every generated board when followed to the end", () => {
    for (let i = 0; i < 60; i += 1) {
      const made = generatePuzzle(`hint-${i}`, "hard");
      let board = newBoard("normal");
      while (!isCleared(made, board)) {
        const hint = findHint(made, board)!;
        if (hint.kind !== "technique" && hint.kind !== "solver") {
          throw new Error(`Unexpected ${hint.kind}`);
        }
        board = applyHint(board, hint)!;
        expect(isDead(made, board)).toBe(false);
      }
      expect(findHint(made, board)).toBeUndefined();
    }
  });
});

describe("hints on a dead board (DESIGN.md 11.2)", () => {
  // 8 + 2, 5 × 2, 15 − 5 and 13 − 3 clear it; 5 + 5 spoils it.
  const wide = handMade(10, [8, 2, 5, 2, 15, 5, 13, 3], [1, 2, 1, 0]);

  it("says how many sets to go back, no more than needed", () => {
    const board = played(wide, [
      [5, "+", 5],
      [13, "−", 3],
    ]);
    const hint = findHint(wide, board)!;
    expect(hint).toEqual({ kind: "dead", undoCount: 2, wrongTarget: false });
    expect(isDead(wide, applyHint(board, hint)!)).toBe(false);
    expect(isDead(wide, undo(board, 1))).toBe(true);
    expect(hintText(hint, 2, 10)).toContain("2 組戻す");
  });

  it("keeps the sets before the mistake", () => {
    const board = played(wide, [
      [13, "−", 3],
      [5, "+", 5],
    ]);
    expect(findHint(wide, board)).toMatchObject({ undoCount: 1 });
  });

  it("sends a wrong provisional target back to the start", () => {
    const board = played(puzzle, [[7, "+", 2]], "provisional");
    const hint = findHint(puzzle, board)!;
    expect(hint).toEqual({ kind: "dead", undoCount: 1, wrongTarget: true });
    expect(applyHint(board, hint)).toEqual(restart(board));
    expect(nextHintLabel(hint, 2)).toBe("推理し直す");
    // It must not give the true target away.
    expect(hintText(hint, 2, 9)).not.toContain("10");
  });

  it("tells a wrong order apart from a wrong provisional target", () => {
    const board = played(wide, [[5, "+", 5]], "provisional");
    expect(findHint(wide, board)).toMatchObject({
      undoCount: 1,
      wrongTarget: false,
    });
  });
});

describe("hints before the first set of the provisional mode", () => {
  it("points at the ÷ and the largest numbers, never at the answer", () => {
    const hint = findHint(puzzle, newBoard("provisional"))!;
    expect(hint.kind).toBe("deduce");
    expect(lastStage(hint)).toBe(2);
    expect(hintFocus(puzzle, hint, 2)).toEqual([puzzle.numbers.indexOf(40)]);
    expect(nextHintLabel(hint, 2)).toBeUndefined();
    expect(applyHint(newBoard("provisional"), hint)).toBeUndefined();
  });

  it("points at nothing large where no ÷ is left", () => {
    const none = handMade(10, [7, 3], [1, 0, 0, 0]);
    const hint = findHint(none, newBoard("provisional"))!;
    expect(hintFocus(none, hint, 2)).toEqual([]);
  });
});

it("has words for every stage of every kind", () => {
  const formula = { large: 5, operator: "+", small: 5 } as const;
  const move = [0, 2, 1] as const;
  const hints: Hint[] = [
    {
      kind: "technique",
      technique: {
        id: "ONLY_PARTNER",
        number: 5,
        formula,
        largeNumber: false,
      },
      formula,
      move,
    },
    {
      kind: "technique",
      technique: { id: "ONLY_OPERATOR", operator: "+", formula },
      formula,
      move,
    },
    { kind: "solver", formula, move },
    { kind: "dead", undoCount: 3, wrongTarget: false },
    { kind: "dead", undoCount: 3, wrongTarget: true },
    { kind: "deduce", divisions: [2], largest: [1] },
  ];
  for (const hint of hints) {
    for (let stage = 1; stage < lastStage(hint); stage += 1) {
      expect(hintText(hint, stage as HintStage, 10)).not.toContain("undefined");
      expect(nextHintLabel(hint, stage as HintStage)).toBeTruthy();
    }
  }
  expect(hintText(hints[0], 2, 10)).toContain("もう 1 つの 5");
});
