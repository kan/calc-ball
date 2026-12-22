import { describe, expect, it } from "vitest";
import { type Move, type Puzzle } from "../src/core/model";
import {
  type LongOptions,
  fitsOptions,
  generateLong,
} from "../src/core/lab/long-generator";
import {
  type LongPuzzle,
  canTakeOff,
  isLongCleared,
  isLongStuck,
  openIds,
  queueNow,
  remainingIds,
} from "../src/core/lab/long-puzzle";
import { longHint, solveLong } from "../src/core/lab/long-solver";

/**
 * Target 10 with 7 + 3 and 13 − 3. Ids: 0 and 1 are the 3s, 2 is 7, 3 is
 * 13, 4 is +, 5 is −.
 */
const PUZZLE: Puzzle = {
  generatorVersion: "lab2",
  difficulty: "normal",
  seed: "test",
  target: 10,
  numbers: [3, 3, 7, 13],
  operators: [1, 1, 0, 0],
};

const QUEUED: LongPuzzle = {
  puzzle: PUZZLE,
  order: [2, 1, 4, 3, 0, 5],
  capacity: 3,
};

/**
 * Target 10 with 7 + 3, 9 + 1 and 13 − 3, where 13 − 3 can also be made
 * first. Ids: 0 is 1, 1 and 2 are the 3s, 3 is 7, 4 is 9, 5 is 13, 6 and 7
 * are +, 8 is −. The − waits last.
 */
const LATE: LongPuzzle = {
  puzzle: {
    ...PUZZLE,
    numbers: [1, 3, 3, 7, 9, 13],
    operators: [2, 1, 0, 0],
  },
  order: [1, 3, 6, 5, 2, 7, 4, 0, 8],
  capacity: 3,
};

describe("the queue", () => {
  it("brings three out for each set taken off", () => {
    expect(openIds(QUEUED, [])).toEqual([1, 2, 4]);
    expect(queueNow(QUEUED, [])).toEqual([3, 0, 5]);
    expect(remainingIds(QUEUED, [])).toHaveLength(6);
    const moves: Move[] = [[2, 4, 1]];
    expect(openIds(QUEUED, moves)).toEqual([0, 3, 5]);
    expect(queueNow(QUEUED, moves)).toEqual([]);
    expect(remainingIds(QUEUED, moves)).toEqual([0, 3, 5]);
    expect(canTakeOff(QUEUED, moves, [3, 5, 0])).toBe(true);
    expect(isLongCleared(QUEUED, [...moves, [3, 5, 0]])).toBe(true);
  });

  it("refuses a bubble still waiting", () => {
    expect(canTakeOff(QUEUED, [], [3, 5, 1])).toBe(false);
  });

  it("hints at a set that keeps the clear", () => {
    expect(longHint(QUEUED, [])).toEqual({ kind: "move", move: [2, 4, 1] });
  });

  it("tells a board that only the queue keeps from clearing", () => {
    // The values clear, but 13, 3 and + are out, and − never comes.
    const moves: Move[] = [[3, 6, 1]];
    expect(isLongStuck(LATE, moves)).toBe(true);
    expect(solveLong(LATE, moves).kind).toBe("dead");
    expect(solveLong(LATE, []).kind).toBe("dead");
  });
});

const OPTIONS: readonly LongOptions[] = [
  { sets: 12, capacity: 18 },
  { sets: 24, capacity: 24 },
  { sets: 36, capacity: 18 },
  { sets: 36, capacity: 36 },
];

describe("the generator", () => {
  it("knows which options make a board", () => {
    expect(fitsOptions({ sets: 24, capacity: 24 })).toBe(true);
    expect(fitsOptions({ sets: 6, capacity: 18 })).toBe(false);
    expect(fitsOptions({ sets: 24, capacity: 20 })).toBe(false);
    expect(fitsOptions({ sets: 24, capacity: 39 })).toBe(false);
  });

  it("gives the same board for the same seed", () => {
    for (const options of OPTIONS) {
      expect(generateLong("same", options)).toEqual(
        generateLong("same", options),
      );
    }
  });

  it.each(OPTIONS)(
    "makes boards that can be cleared: $sets sets, $capacity out",
    (options) => {
      for (let i = 0; i < 6; i += 1) {
        const long = generateLong(`seed-${i}`, options);
        expect(long.puzzle.numbers).toHaveLength(options.sets * 2);
        expect(openIds(long, [])).toHaveLength(options.capacity);
        const solution = solveLong(long, []);
        expect(solution.kind).toBe("clear");
        if (solution.kind !== "clear") continue;
        const played: Move[] = [];
        for (const move of solution.moves) {
          expect(canTakeOff(long, played, move)).toBe(true);
          played.push(move);
        }
        expect(isLongCleared(long, played)).toBe(true);
      }
    },
  );
});
