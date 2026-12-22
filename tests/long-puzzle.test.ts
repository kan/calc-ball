import { describe, expect, it } from "vitest";
import { type Move, type Puzzle } from "../src/core/model";
import {
  type LongOptions,
  fitsOptions,
  generateLong,
  pileCount,
} from "../src/core/lab/long-generator";
import {
  type LongPuzzle,
  canTakeOff,
  isLongCleared,
  isLongStuck,
  openIds,
  pilesNow,
  queueNow,
  remainingIds,
} from "../src/core/lab/long-puzzle";
import { longHint, solveLong } from "../src/core/lab/long-solver";

/**
 * Target 10 with 7 + 3 and 13 − 3. Ids: 0 and 1 are the 3s, 2 is 7, 3 is
 * 13, 4 is +, 5 is −.
 */
const PUZZLE: Puzzle = {
  generatorVersion: "lab1",
  difficulty: "normal",
  seed: "test",
  target: 10,
  numbers: [3, 3, 7, 13],
  operators: [1, 1, 0, 0],
};

/** 13 lies under one of the 3s. */
const PILED: LongPuzzle = {
  puzzle: PUZZLE,
  layout: { kind: "stack", piles: [[2], [0, 3], [1], [4], [5]] },
};

const QUEUED: LongPuzzle = {
  puzzle: PUZZLE,
  layout: { kind: "refill", order: [2, 1, 4, 3, 0, 5], capacity: 3 },
};

describe("piles", () => {
  it("lets only the tops be chosen", () => {
    expect(openIds(PILED, [])).toEqual([0, 1, 2, 4, 5]);
    expect(pilesNow(PILED, []).get(0)).toEqual([3]);
    expect(remainingIds(PILED, [])).toHaveLength(6);
  });

  it("frees the bubble under one that went", () => {
    const moves: Move[] = [[2, 4, 0]];
    expect(canTakeOff(PILED, [], moves[0])).toBe(true);
    expect(openIds(PILED, moves)).toEqual([1, 3, 5]);
    expect(canTakeOff(PILED, moves, [3, 5, 1])).toBe(true);
  });

  it("refuses a bubble still covered", () => {
    expect(canTakeOff(PILED, [], [3, 5, 1])).toBe(false);
  });

  it("tells a board that the piles keep from clearing", () => {
    // 7 + the other 3 leaves 13 under the 3 it would need.
    const wrong: Move[] = [[2, 4, 1]];
    expect(solveLong(PILED, wrong).kind).toBe("dead");
    expect(isLongStuck(PILED, wrong)).toBe(true);
    expect(longHint(PILED, wrong)).toEqual({ kind: "back", count: 1 });
  });

  it("hints at a set that keeps the clear", () => {
    expect(longHint(PILED, [])).toEqual({ kind: "move", move: [2, 4, 0] });
  });
});

describe("the queue", () => {
  it("brings three out for each set taken off", () => {
    expect(openIds(QUEUED, [])).toEqual([1, 2, 4]);
    expect(queueNow(QUEUED, [])).toEqual([3, 0, 5]);
    const moves: Move[] = [[2, 4, 1]];
    expect(openIds(QUEUED, moves)).toEqual([0, 3, 5]);
    expect(queueNow(QUEUED, moves)).toEqual([]);
    expect(canTakeOff(QUEUED, moves, [3, 5, 0])).toBe(true);
    expect(isLongCleared(QUEUED, [...moves, [3, 5, 0]])).toBe(true);
  });

  it("refuses a bubble still waiting", () => {
    expect(canTakeOff(QUEUED, [], [3, 5, 1])).toBe(false);
  });
});

const OPTIONS: readonly LongOptions[] = [
  { kind: "stack", sets: 12, layers: 2, capacity: 24 },
  { kind: "stack", sets: 24, layers: 3, capacity: 24 },
  { kind: "stack", sets: 36, layers: 3, capacity: 24 },
  { kind: "refill", sets: 24, layers: 3, capacity: 24 },
  { kind: "refill", sets: 36, layers: 3, capacity: 18 },
];

describe("the generator", () => {
  it("knows which options make a board", () => {
    expect(
      fitsOptions({ kind: "stack", sets: 36, layers: 2, capacity: 24 }),
    ).toBe(false);
    expect(
      fitsOptions({ kind: "refill", sets: 6, layers: 3, capacity: 18 }),
    ).toBe(false);
    expect(pileCount(24, 3)).toBe(30);
  });

  it("gives the same board for the same seed", () => {
    for (const options of OPTIONS) {
      expect(generateLong("same", options)).toEqual(
        generateLong("same", options),
      );
    }
  });

  it.each(OPTIONS)(
    "makes boards that can be cleared: $kind $sets",
    (options) => {
      for (let i = 0; i < 6; i += 1) {
        const long = generateLong(`seed-${i}`, options);
        expect(long.puzzle.numbers).toHaveLength(options.sets * 2);
        if (long.layout.kind === "stack") {
          expect(long.layout.piles.length).toBeLessThanOrEqual(36);
          for (const pile of long.layout.piles) {
            expect(pile.length).toBeLessThanOrEqual(options.layers);
          }
        } else {
          expect(openIds(long, [])).toHaveLength(options.capacity);
        }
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
