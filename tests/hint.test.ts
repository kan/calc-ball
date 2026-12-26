import { describe, expect, it } from "vitest";
import { generatePuzzle, hidesTarget } from "../src/core/generator";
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

const DEDUCE = {
  kind: "deduce",
  clue: "largest",
  operator: "÷",
  count: 3,
  operators: [2],
  numbers: [1],
  numberCount: 3,
  targets: { min: 6, max: 15 },
  queued: true,
} as const;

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
    ["c4", "hard"],
    ["c5", "hard"],
    ["c6", "hard"],
    ["c7", "hard"],
  ] as const)(
    "clears every %s %s board followed to the end",
    (version, difficulty) => {
      for (let i = 0; i < 60; i += 1) {
        const made = generatePuzzle(`hint-${i}`, difficulty, version);
        let board = hidesTarget(made) ? reveal(newBoard()) : newBoard();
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
    for (let i = 0; i < 40; i += 1) {
      const version = i % 2 === 0 ? "c3" : "c4";
      const waiting = generatePuzzle(`deduce-${i}`, "hard", version);
      const hint = findHint(waiting, newBoard())!;
      if (hint.kind !== "deduce") throw new Error(hint.kind);
      const adds = version === "c4";
      const count = waiting.operators[adds ? 0 : 3];
      expect(hint).toMatchObject({
        operator: adds ? "+" : "÷",
        count,
        numberCount: adds
          ? waiting.numbers.filter((n) => n < 20).length
          : count,
        queued: true,
      });
      const out = openBubbles(waiting, []);
      expect(out).toEqual(
        expect.arrayContaining([...hint.operators, ...hint.numbers]),
      );
      // Every number on the board further out than the last one looked at is
      // lit, and of those equal to it as many as there is room for.
      const looked = adds
        ? waiting.numbers.slice(0, hint.numberCount)
        : waiting.numbers.slice(-hint.numberCount).reverse();
      const last = looked.at(-1)!;
      const isFurther = (n: number) => (adds ? n < last : n > last);
      const isLit = (id: number) => hint.numbers.includes(id);
      const numbersOut = out.filter((id) => id < waiting.numbers.length);
      const equal = numbersOut.filter((id) => waiting.numbers[id] === last);
      expect(
        numbersOut.filter((id) => isFurther(waiting.numbers[id])).every(isLit),
      ).toBe(true);
      expect(equal.filter(isLit)).toHaveLength(
        Math.min(equal.length, looked.filter((n) => n === last).length),
      );
      const words = hintText(hint, 1, undefined);
      expect(words).toContain(`控えも含めて ${count} 個`);
      expect(words).toContain(version === "c4" ? "6〜20" : "6〜15");
    }
  });

  it("looks at every number that could be a multiple of the target", () => {
    const made = generatePuzzle("multiples", "hard", "c5");
    const hint = findHint(made, newBoard())!;
    const out = openBubbles(made, []).filter((id) => made.numbers[id] >= 12);
    const lit = out.filter((id) => id < made.numbers.length);
    expect([...hintFocus(made, hint, 2)].sort()).toEqual([...lit].sort());
    expect(hintText(hint, 2, undefined)).toContain("12 以上の");
  });

  it.each(["c1", "c3", "c4", "c5"])(
    "finds the target of most %s boards, looking where it says",
    (version) => {
      let found = 0;
      for (let i = 0; i < 100; i += 1) {
        // Everything out, so that all there is to look at is lit.
        const { refill: _, ...all } = generatePuzzle(`d${i}`, "hard", version);
        const hint = findHint(all, newBoard())!;
        if (hint.kind !== "deduce") throw new Error(hint.kind);
        const lit = hint.numbers.map((id) => all.numbers[id]);
        const count = (n: number) => lit.filter((m) => m === n).length;
        const score = (guess: number) => {
          if (hint.operator === "÷") {
            return lit.filter((n) => [2, 3, 4].includes(n / guess)).length;
          }
          let pairs = 0;
          for (let a = 1; a * 2 < guess; a += 1) {
            pairs += Math.min(count(a), count(guess - a));
          }
          return pairs + Math.floor(count(guess / 2) / 2);
        };
        const { min, max } = hint.targets;
        const scores = Array.from({ length: max - min + 1 }, (_, k) =>
          score(min + k),
        );
        const best = Math.max(...scores);
        if (
          scores[all.target - min] === best &&
          scores.filter((s) => s === best).length === 1
        ) {
          found += 1;
        }
      }
      expect(found).toBeGreaterThan(70);
    },
  );

  it("says how many of the numbers are lit, and where the rest are", () => {
    const words = (numbers: number[]) =>
      hintText({ ...DEDUCE, count: 2, numberCount: 2, numbers }, 2, undefined);
    expect(words([])).toContain("どれもまだ控えにあります");
    expect(words([1])).toContain("盤面にある 1 個を光らせました");
    expect(words([1, 2])).not.toContain("控え");
  });

  it("points at the numbers that can be added where + tells the most", () => {
    const made = handMade(10, [7, 3, 26, 16], [1, 1, 0, 0]);
    const adding = { ...hidden(made), generatorVersion: "c4" };
    const hint = findHint(adding, newBoard())!;
    expect(hintFocus(adding, hint, 1)).toEqual([4]);
    expect(hintFocus(adding, hint, 2)).toEqual([0, 1, 2]);
    expect(hintText(hint, 2, undefined)).toContain("20 より小さい 3 個の数を");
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
    DEDUCE,
    { ...DEDUCE, clue: "sums", operator: "+" },
    { ...DEDUCE, clue: "multiples" },
  ];
  for (const hint of hints) {
    for (let stage = 1; stage < lastStage(hint); stage += 1) {
      expect(hintText(hint, stage as HintStage, 10)).not.toContain("undefined");
      expect(nextHintLabel(hint, stage as HintStage)).toBeTruthy();
    }
  }
  expect(hintText(hints[0], 2, 10)).toContain("もう 1 つの 5");
});
