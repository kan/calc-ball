/**
 * Generator c7: a lighter 上級 than c6 (DESIGN.md chapter 12). It has fewer
 * sets, about half of its subtractions are by one digit, and fewer of the
 * first moves spoil the clear. Once released it is frozen.
 */
import { drawFormula, drawOperators } from "./generator-c1";
import {
  type RefillingKind,
  type SetDrawing,
  generateRefilling,
} from "./generator-c2";
import { C4_NUMBERS } from "./generator-c4";
import { decidedOrder } from "./generator-c6";
import { type Puzzle } from "./model";
import { randomInt } from "./random";

export const C7 = "c7";

export const C7_KIND: RefillingKind = {
  sets: 24,
  capacity: 24,
  minTrapPercent: 10,
  maxTrapPercent: 25,
};

const C7_DRAWING: SetDrawing = {
  ...C4_NUMBERS,
  operators: drawOperators,
  formula(target, operator, random) {
    // c1 takes 1 to 9 away, c4 10 or more.
    const small = operator === "−" && randomInt(random, 2) === 0;
    return (small ? drawFormula : C4_NUMBERS.formula)(target, operator, random);
  },
  order: decidedOrder,
};

export function generateC7(seed: string): Puzzle {
  return generateRefilling(C7, "hard", C7_KIND, seed, C7_DRAWING);
}
