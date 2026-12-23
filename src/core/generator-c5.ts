/**
 * Generator c5: 上級 with more × and ÷ than c4 (DESIGN.md 14.1). With so few
 * of them, too many formulas fitted any target, and it was hard to narrow
 * down. Once released it is frozen.
 */
import { generateRefilling } from "./generator-c2";
import { C4_KIND, drawingWith } from "./generator-c4";
import { type Puzzle } from "./model";

export const C5 = "c5";

const C5_DRAWING = drawingWith({
  times: { min: 2, max: 6 },
  divisions: { min: 4, max: 6 },
});

/** The size of the board and the targets are those of c4. */
export function generateC5(seed: string): Puzzle {
  return generateRefilling(C5, "hard", C4_KIND, seed, C5_DRAWING);
}
