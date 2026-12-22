import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { generatePuzzle } from "../src/core/generator";
import { isFairBoard, puzzleId } from "../src/core/puzzle-identity";
import { QUEUED, handMade } from "./helpers";

describe("the puzzle ID (DATA_CONTRACT.md)", () => {
  const puzzle = generatePuzzle("identity", "normal", "c1");

  it("hashes the version, target, numbers and operators, and nothing else", async () => {
    const definition = JSON.stringify([
      "p1",
      "c1",
      puzzle.target,
      puzzle.numbers,
      puzzle.operators,
    ]);
    const hash = createHash("sha256").update(definition).digest("hex");
    expect(await puzzleId(puzzle)).toBe(`p1:${hash}`);
    expect(
      await puzzleId({ ...puzzle, seed: "x", difficulty: "hard" } as never),
    ).toBe(`p1:${hash}`);
  });

  it("hashes what comes out when, too, where bubbles wait", async () => {
    const refilled = generatePuzzle("identity", "normal", "c2");
    const { target, numbers, operators, refill } = refilled;
    const definition = JSON.stringify([
      "p1",
      "c2",
      target,
      numbers,
      operators,
      refill!.capacity,
      refill!.order,
    ]);
    const hash = createHash("sha256").update(definition).digest("hex");
    expect(await puzzleId(refilled)).toBe(`p1:${hash}`);
  });

  it("refuses an order that is not one, or that never lets it clear", () => {
    expect(isFairBoard(QUEUED)).toBe(true);
    const { capacity, order } = QUEUED.refill!;
    const withRefill = (refill: unknown) => isFairBoard({ ...QUEUED, refill });
    expect(withRefill(null)).toBe(false);
    expect(withRefill({ capacity, order: "x" })).toBe(false);
    expect(withRefill({ capacity: 4, order })).toBe(false);
    expect(withRefill({ capacity: order.length, order })).toBe(false);
    expect(withRefill({ capacity, order: order.slice(1) })).toBe(false);
    expect(withRefill({ capacity, order: [...order.slice(1), order[1]] })).toBe(
      false,
    );
    // The two 2s the other way round are the same board in another form.
    const swapped = order.map((id) => (id === 0 ? 1 : id === 1 ? 0 : id));
    expect(withRefill({ capacity, order: swapped })).toBe(false);
    // 5, 2 and − come out first, and never go.
    expect(withRefill({ capacity, order: [2, 0, 4, 3, 1, 5] })).toBe(false);
  });

  it("refuses a board that does not clear, or clears with two targets", async () => {
    // 9 − 1 = 10 − 2 = 8, and 9 − 10 = 1 = 2 − 1.
    const two = handMade(8, [9, 10, 1, 2], [0, 2, 0, 0]);
    expect(isFairBoard(two)).toBe(false);
    await expect(puzzleId(two)).rejects.toThrow();
    const dead = handMade(10, [8, 2, 5, 5], [1, 0, 1, 0]);
    expect(isFairBoard(dead)).toBe(false);
    expect(isFairBoard({ target: 10, numbers: "x", operators: [] })).toBe(
      false,
    );
  });
});
