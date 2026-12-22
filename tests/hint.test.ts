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
  open,
  restart,
  reveal,
  takeOff,
  undo,
} from "../src/core/play";
import { openBubbles } from "../src/core/rules";
import { hintText, nextHintLabel } from "../src/ui/hint-view";
import { LATE, QUEUED, UNDECIDED, handMade, hidden, played } from "./helpers";

const puzzle = handMade(10, [7, 3, 13, 3, 40, 4, 5, 2], [1, 1, 1, 1]);

describe("hints on a board that can be cleared", () => {
  it("looks at the large numbers first, then says why, then does it", () => {
    const hint = findHint(puzzle, newBoard())!;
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
    const start = newBoard();
    const hint = findHint(UNDECIDED, start)!;
    if (hint.kind !== "solver") throw new Error(`Unexpected ${hint.kind}`);
    expect(hintText(hint, 1, 6)).toContain("定石だけで決まる組はありません");
    expect(isDead(UNDECIDED, takeOff(start, hint.move))).toBe(false);
  });

  it("shows no set that waits, nor a decided one that spoils the order", () => {
    // 13 has one partner and is the largest, but 13 − 3 first is a dead end.
    const hint = findHint(LATE, newBoard())!;
    expect(hint).toMatchObject({
      kind: "technique",
      formula: { large: 7, operator: "+", small: 3 },
    });
    expect(hintText(hint, 2, 10)).toContain("控えも含めて 3 だけ");
    const last = findHint(QUEUED, played(QUEUED, [[5, "×", 2]]))!;
    expect(hintText(last, 2, 10)).not.toContain("控え");
    // 12 − 2 is decided too, and all of it waits.
    const next = findHint(QUEUED, newBoard())!;
    expect(next).toMatchObject({ move: [2, 5, 0] });
  });

  it.each([
    ["c1", "normal"],
    ["c2", "normal"],
    ["c3", "easy"],
    ["c3", "hard"],
  ] as const)(
    "clears every %s %s board followed to the end",
    (version, difficulty) => {
      for (let i = 0; i < 60; i += 1) {
        const made = generatePuzzle(`hint-${i}`, difficulty, version);
        let board = difficulty === "hard" ? reveal(newBoard()) : newBoard();
        while (!isCleared(made, board)) {
          const hint = findHint(made, board)!;
          if (hint.kind !== "technique" && hint.kind !== "solver") {
            throw new Error(`Unexpected ${hint.kind}`);
          }
          const out = open(made, board);
          expect(hint.move.every((id) => out.includes(id))).toBe(true);
          board = applyHint(board, hint)!;
          expect(isDead(made, board)).toBe(false);
        }
        expect(findHint(made, board)).toBeUndefined();
      }
    },
  );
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

  it("goes back when only the order spoiled it", () => {
    const board = played(LATE, [[13, "−", 3]]);
    expect(findHint(LATE, board)).toEqual({
      kind: "dead",
      undoCount: 1,
      wrongTarget: false,
    });
  });

  it("keeps the sets before the mistake", () => {
    const board = played(wide, [
      [13, "−", 3],
      [5, "+", 5],
    ]);
    expect(findHint(wide, board)).toMatchObject({ undoCount: 1 });
  });

  it("sends a wrong provisional target back to the start", () => {
    const board = played(hidden(puzzle), [[7, "+", 2]]);
    const hint = findHint(hidden(puzzle), board)!;
    expect(hint).toEqual({ kind: "dead", undoCount: 1, wrongTarget: true });
    expect(applyHint(board, hint)).toEqual(restart(board));
    expect(nextHintLabel(hint, 2)).toBe("推理し直す");
    // It must not give the true target away.
    expect(hintText(hint, 2, 9)).not.toContain("10");
  });

  it("tells a wrong order apart from a wrong provisional target", () => {
    const board = played(hidden(wide), [[5, "+", 5]]);
    expect(findHint(hidden(wide), board)).toMatchObject({
      undoCount: 1,
      wrongTarget: false,
    });
  });
});

describe("hints before the first set with the target hidden", () => {
  it("points at the ÷ and the largest numbers, never at the answer", () => {
    const hint = findHint(hidden(puzzle), newBoard())!;
    expect(hint.kind).toBe("deduce");
    expect(lastStage(hint)).toBe(2);
    expect(hintFocus(puzzle, hint, 2)).toEqual([puzzle.numbers.indexOf(40)]);
    expect(nextHintLabel(hint, 2)).toBeUndefined();
    expect(applyHint(newBoard(), hint)).toBeUndefined();
  });

  it("counts the waiting ones, and points only at those on the board", () => {
    for (let i = 0; i < 20; i += 1) {
      const waiting = generatePuzzle(`deduce-${i}`, "hard", "c3");
      const hint = findHint(waiting, newBoard())!;
      if (hint.kind !== "deduce") throw new Error(hint.kind);
      const divisions = waiting.operators[3];
      expect(hint).toMatchObject({ count: divisions, queued: true });
      const out = openBubbles(waiting, []);
      expect(out).toEqual(
        expect.arrayContaining([...hint.divisions, ...hint.largest]),
      );
      // Every number on the board above the smallest of the largest is lit,
      // and of those equal to it as many as there is room for.
      const smallest = waiting.numbers.slice(-divisions)[0];
      const above = waiting.numbers.filter((n) => n > smallest).length;
      const isLit = (id: number) => hint.largest.includes(id);
      const numbersOut = out.filter((id) => id < waiting.numbers.length);
      const equal = numbersOut.filter((id) => waiting.numbers[id] === smallest);
      expect(
        numbersOut.filter((id) => waiting.numbers[id] > smallest).every(isLit),
      ).toBe(true);
      expect(equal.filter(isLit)).toHaveLength(
        Math.min(equal.length, divisions - above),
      );
      expect(hintText(hint, 1, undefined)).toContain(
        `控えも含めて ${divisions} 個`,
      );
    }
  });

  it("says how many of the largest are lit, and where the rest are", () => {
    const words = (largest: number[]) =>
      hintText(
        { kind: "deduce", count: 2, divisions: [], largest, queued: true },
        2,
        undefined,
      );
    expect(words([])).toContain("どれもまだ控えにあります");
    expect(words([1])).toContain("盤面にある 1 個を光らせました");
    expect(words([1, 2])).not.toContain("控え");
  });

  it("points at nothing large where no ÷ is left", () => {
    const none = hidden(handMade(10, [7, 3], [1, 0, 0, 0]));
    const hint = findHint(none, newBoard())!;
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
      queued: false,
    },
    {
      kind: "technique",
      technique: { id: "ONLY_OPERATOR", operator: "+", formula },
      formula,
      move,
      queued: true,
    },
    { kind: "solver", formula, move, queued: false },
    { kind: "solver", formula, move, queued: true },
    { kind: "dead", undoCount: 3, wrongTarget: false },
    { kind: "dead", undoCount: 3, wrongTarget: true },
    { kind: "deduce", count: 1, divisions: [2], largest: [1], queued: false },
    { kind: "deduce", count: 3, divisions: [2], largest: [1], queued: true },
  ];
  for (const hint of hints) {
    for (let stage = 1; stage < lastStage(hint); stage += 1) {
      expect(hintText(hint, stage as HintStage, 10)).not.toContain("undefined");
      expect(nextHintLabel(hint, stage as HintStage)).toBeTruthy();
    }
  }
  expect(hintText(hints[0], 2, 10)).toContain("もう 1 つの 5");
});
