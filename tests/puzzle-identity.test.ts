import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { generatePuzzle } from "../src/core/generator";
import { isFairBoard, puzzleId } from "../src/core/puzzle-identity";
import { handMade } from "./helpers";

describe("the puzzle ID (DATA_CONTRACT.md)", () => {
  const puzzle = generatePuzzle("identity", "normal");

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
