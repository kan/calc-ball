import { describe, expect, it } from "vitest";
import { drawCandidate, drawTarget } from "../src/core/generator-c1";
import { OPERATORS } from "../src/core/model";
import { createWideSeededRandom, randomInt } from "../src/core/random";
import {
  type Pool,
  calculate,
  formulasFor,
  fullPool,
  without,
} from "../src/core/rules";
import {
  clearableTargets,
  isClearable,
  keepsClearable,
  solve,
} from "../src/core/solver";
import { handMade } from "./helpers";

const isEmpty = (pool: Pool) =>
  [...pool.numbers, ...pool.operators].every((count) => count === 0);

/**
 * The same question answered the plain way: every pair of numbers with every
 * operator, with none of the solver's reasoning.
 */
function clearsByTryingAll(
  numbers: readonly number[],
  operators: readonly number[],
  target: number,
): boolean {
  if (numbers.length === 0) return true;
  const [first, ...rest] = numbers;
  return rest.some((other, i) =>
    OPERATORS.some(
      (operator, k) =>
        operators[k] > 0 &&
        calculate(first, operator, other) === target &&
        clearsByTryingAll(
          rest.filter((_, j) => j !== i),
          operators.map((count, j) => (j === k ? count - 1 : count)),
          target,
        ),
    ),
  );
}

describe("solve", () => {
  it("gives sets that clear the board", () => {
    const puzzle = handMade(10, [7, 3, 13, 3, 40, 4, 5, 2], [1, 1, 1, 1]);
    const solution = solve(fullPool(puzzle), 10)!;
    expect(solution).toHaveLength(4);
    expect(isEmpty(solution.reduce(without, fullPool(puzzle)))).toBe(true);
  });

  it("says a dead board is dead though formulas are left", () => {
    // 8 + 2 and 5 × 2 can be made, but they want the same 2.
    const pool = fullPool(handMade(10, [8, 2, 5, 5], [1, 0, 1, 0]));
    expect(formulasFor(pool, 10).length).toBeGreaterThan(0);
    expect(isClearable(pool, 10)).toBe(false);
  });

  it("finds which first formula spoils the clear", () => {
    // 8 + 2, 5 × 2, 15 − 5 and 13 − 3 clear it; 5 + 5 takes the + of the 8.
    const pool = fullPool(
      handMade(10, [8, 2, 5, 2, 15, 5, 13, 3], [1, 2, 1, 0]),
    );
    expect(isClearable(pool, 10)).toBe(true);
    const spoils = formulasFor(pool, 10).filter(
      (formula) => !keepsClearable(pool, 10, formula),
    );
    expect(spoils).toEqual([{ large: 5, operator: "+", small: 5 }]);
  });

  it("agrees with trying everything, on boards that clear and that do not", () => {
    let clearable = 0;
    let dead = 0;
    for (let i = 0; i < 400; i += 1) {
      const random = createWideSeededRandom(`solver:${i}`);
      const { target, numbers, operators } = drawCandidate(
        "easy",
        drawTarget(random),
        random,
      );
      // Half of the sets are drawn away at random, so the rest may be dead.
      const left = [...numbers];
      const ops = [...operators];
      for (let n = 0; n < 4; n += 1) {
        left.splice(randomInt(random, left.length), 1);
        left.splice(randomInt(random, left.length), 1);
        const held = ops.flatMap((count, k) => (count > 0 ? [k] : []));
        ops[held[randomInt(random, held.length)]] -= 1;
      }
      // Some are made to clear by construction.
      const puzzle =
        i % 2 === 0
          ? { numbers: left, operators: ops }
          : { numbers, operators: [...operators] };
      const expected = clearsByTryingAll(
        [...puzzle.numbers].reverse(),
        puzzle.operators,
        target,
      );
      const pool = fullPool(
        handMade(
          target,
          [...puzzle.numbers],
          puzzle.operators as [number, number, number, number],
        ),
      );
      expect(isClearable(pool, target)).toBe(expected);
      if (expected) clearable += 1;
      else dead += 1;
    }
    expect(clearable).toBeGreaterThan(50);
    expect(dead).toBeGreaterThan(50);
  });
});

describe("clearableTargets", () => {
  it("finds the targets outside 6 to 15 as well", () => {
    // 1 + 2 = 3; 2 + 2 and 2 × 2 are both 4.
    expect(
      clearableTargets(fullPool(handMade(6, [1, 2], [1, 0, 0, 0]))),
    ).toEqual([3]);
    expect(
      clearableTargets(fullPool(handMade(6, [2, 2, 2, 2], [1, 0, 1, 0]))),
    ).toEqual([4]);
  });

  it("finds more than one where the pairs can be made two ways", () => {
    // 12 ÷ 2 = 24 ÷ 4 = 6, and 24 ÷ 12 = 4 ÷ 2 = 2.
    expect(
      clearableTargets(fullPool(handMade(6, [12, 24, 2, 4], [0, 0, 0, 2]))),
    ).toEqual([2, 6]);
    // 9 − 1 = 8 = 10 − 2, and 9 − 2 = 7 against 10 − 1 = 9.
    expect(
      clearableTargets(fullPool(handMade(8, [9, 10, 1, 2], [0, 2, 0, 0]))),
    ).toEqual([1, 8]);
  });

  it("agrees with trying every target", () => {
    for (let i = 0; i < 60; i += 1) {
      const random = createWideSeededRandom(`targets:${i}`);
      const candidate = drawCandidate("easy", drawTarget(random), random);
      const pool = fullPool(candidate);
      const all = Array.from({ length: 3600 }, (_, n) => n + 1).filter(
        (target) => isClearable(pool, target),
      );
      expect(clearableTargets(pool)).toEqual(all);
    }
  });
});
