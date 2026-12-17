import { describe, expect, it } from "vitest";
import {
  EMPTY_SELECTION,
  type Selection,
  formulaSlots,
  select,
  selectedMove,
} from "../src/core/selection";
import { handMade } from "./helpers";

// Ids: 0:3 1:5 2:7 3:13, then 4:+ 5:−.
const puzzle = handMade(10, [3, 13, 7, 5], [1, 1, 0, 0]);

function choose(...ids: number[]): Selection {
  return ids.reduce(
    (selection, id) => select(puzzle, selection, id).selection,
    EMPTY_SELECTION,
  );
}

describe("choosing bubbles (DESIGN.md chapter 5)", () => {
  it.each([
    [0, 3, 5],
    [0, 5, 3],
    [3, 0, 5],
    [3, 5, 0],
    [5, 0, 3],
    [5, 3, 0],
  ])("makes 13 − 3 from the order %i, %i, %i", (...ids) => {
    expect(selectedMove(puzzle, choose(...ids))).toEqual([3, 5, 0]);
  });

  it("is no formula until all three are there", () => {
    expect(selectedMove(puzzle, choose(0, 3))).toBeUndefined();
    expect(selectedMove(puzzle, choose(0, 5))).toBeUndefined();
  });

  it("lets go of a bubble chosen again", () => {
    expect(choose(0, 5, 0)).toEqual({ numbers: [], operator: 5 });
    expect(choose(0, 5, 5)).toEqual({ numbers: [0] });
    expect(select(puzzle, choose(0), 0).outcome).toBe("removed");
  });

  it("swaps the operator for another", () => {
    const result = select(puzzle, choose(0, 4), 5);
    expect(result).toEqual({
      selection: { numbers: [0], operator: 5 },
      outcome: "replaced",
    });
  });

  it("refuses a third number and keeps the two", () => {
    const two = choose(0, 1);
    expect(select(puzzle, two, 2)).toEqual({ selection: two, outcome: "full" });
  });

  it("shows the formula with the larger number first", () => {
    const slots = (...ids: number[]) => formulaSlots(puzzle, choose(...ids));
    expect(slots(0)).toEqual([0, undefined, undefined]);
    expect(slots(0, 3)).toEqual([3, undefined, 0]);
    expect(slots(5, 0, 3)).toEqual([3, 5, 0]);
  });
});
