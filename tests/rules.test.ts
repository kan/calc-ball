import { describe, expect, it } from "vitest";
import { bubbleCount, operatorOf } from "../src/core/model";
import {
  calculate,
  formulasFor,
  fullPool,
  isWellFormedMove,
  moveAnswer,
  movesFit,
  remainingBubbles,
  toMove,
} from "../src/core/rules";
import { handMade } from "./helpers";

describe("calculate", () => {
  it.each([
    [3, "+", 13, 16],
    [3, "−", 13, 10],
    [13, "−", 3, 10],
    [3, "×", 4, 12],
    [4, "÷", 40, 10],
    [40, "÷", 4, 10],
    [5, "−", 5, 0],
    [5, "÷", 5, 1],
  ] as const)("%i %s %i = %i", (a, operator, b, answer) => {
    expect(calculate(a, operator, b)).toBe(answer);
  });

  it("has no answer for a division with a remainder", () => {
    expect(calculate(40, "÷", 3)).toBeUndefined();
    expect(calculate(3, "÷", 40)).toBeUndefined();
  });
});

describe("bubbles and moves (DATA_CONTRACT.md)", () => {
  // Ids: 0:3 1:3 2:4 3:7 4:13 5:40, then 6:+ 7:− 8:÷.
  const puzzle = handMade(10, [7, 3, 13, 3, 40, 4], [1, 1, 0, 1]);

  it("numbers the operators after the numbers, in the contract's order", () => {
    expect(bubbleCount(puzzle)).toBe(9);
    expect([6, 7, 8].map((id) => operatorOf(puzzle, id))).toEqual([
      "+",
      "−",
      "÷",
    ]);
    expect(() => operatorOf(puzzle, 0)).toThrow();
    expect(() => operatorOf(puzzle, 9)).toThrow();
  });

  it("makes the same move whatever the order the numbers were chosen in", () => {
    expect(toMove(puzzle, 0, 7, 4)).toEqual([4, 7, 0]);
    expect(toMove(puzzle, 4, 7, 0)).toEqual([4, 7, 0]);
    expect(moveAnswer(puzzle, [4, 7, 0])).toBe(10);
  });

  it("puts the lower id first for equal numbers", () => {
    expect(toMove(puzzle, 1, 6, 0)).toEqual([0, 6, 1]);
    expect(isWellFormedMove(puzzle, [0, 6, 1])).toBe(true);
    expect(isWellFormedMove(puzzle, [1, 6, 0])).toBe(false);
  });

  it.each([
    [[0, 7, 4]],
    [[4, 7]],
    [[4, 0, 7]],
    [[4, 7, 4]],
    [[4, 9, 0]],
    [[-1, 7, 0]],
    [[4.5, 7, 0]],
  ])("refuses %j as a move", (move) => {
    expect(isWellFormedMove(puzzle, move)).toBe(false);
  });

  it("accepts the sets in any order, but no bubble twice and no other answer", () => {
    const all = [
      [3, 6, 0],
      [4, 7, 1],
      [5, 8, 2],
    ];
    expect(movesFit(puzzle, all, 10)).toBe(true);
    expect(movesFit(puzzle, [...all].reverse(), 10)).toBe(true);
    expect(movesFit(puzzle, all, 11)).toBe(false);
    expect(movesFit(puzzle, [all[0], [4, 7, 0]], 10)).toBe(false);
  });

  it("lists what is left", () => {
    expect(remainingBubbles(puzzle, [[4, 7, 0]])).toEqual([1, 2, 3, 5, 6, 8]);
  });
});

describe("formulasFor", () => {
  it("lists each different formula once, however many bubbles make it", () => {
    const pool = fullPool(handMade(10, [5, 5, 2, 2, 8, 20], [1, 0, 1, 1]));
    expect(formulasFor(pool, 10)).toEqual([
      { large: 20, operator: "÷", small: 2 },
      { large: 8, operator: "+", small: 2 },
      { large: 5, operator: "+", small: 5 },
      { large: 5, operator: "×", small: 2 },
    ]);
  });

  it("does not pair a single bubble with itself", () => {
    const pool = fullPool(handMade(10, [5, 1], [1, 0, 0, 0]));
    expect(formulasFor(pool, 10)).toEqual([]);
  });

  it("uses only the operators left", () => {
    const pool = fullPool(handMade(10, [5, 2], [1, 0, 0, 0]));
    expect(formulasFor(pool, 10)).toEqual([]);
  });

  it("never makes a target out of equal numbers subtracted", () => {
    const pool = fullPool(handMade(10, [5, 5], [0, 1, 0, 0]));
    for (let target = 1; target <= 60; target += 1) {
      expect(formulasFor(pool, target)).toEqual([]);
    }
  });
});
