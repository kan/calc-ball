/**
 * Generator c6: 上級 that shows its target, with 30 sets (DESIGN.md chapter
 * 12). Nothing has to be kept from giving the target away, so the operators
 * are drawn as c1 does; the numbers stay those of c4. Once released it is
 * frozen.
 */
import { drawOperators } from "./generator-c1";
import {
  C2_TECHNIQUES,
  type RefillingKind,
  type SetDrawing,
  generateRefilling,
} from "./generator-c2";
import { C4_KIND, C4_NUMBERS } from "./generator-c4";
import { type Puzzle } from "./model";
import { type RandomSource, randomInt } from "./random";
import { type Formula, type Pool, without } from "./rules";
import { decidedFormulas } from "./techniques";

export const C6 = "c6";

export const C6_KIND: RefillingKind = { ...C4_KIND, sets: 30 };

/**
 * The sets in an order the techniques find them in, or undefined where they
 * do not find them all. Bubbles that come out for it leave every board to
 * the techniques. For a random order that is rare with this many sets: for
 * the target 12, one candidate in 70 passed, and making a board took up to
 * a second. c7 uses it too.
 */
export function decidedOrder(
  pool: Pool,
  target: number,
  random: RandomSource,
): Formula[] | undefined {
  const order: Formula[] = [];
  let rest = pool;
  while (rest.numbers.some((count) => count > 0)) {
    const decided = decidedFormulas(rest, target, C2_TECHNIQUES);
    if (decided.length === 0) return undefined;
    const next = decided[randomInt(random, decided.length)];
    order.push(next);
    rest = without(rest, next);
  }
  return order;
}

const C6_DRAWING: SetDrawing = {
  ...C4_NUMBERS,
  operators: drawOperators,
  order: decidedOrder,
};

export function generateC6(seed: string): Puzzle {
  return generateRefilling(C6, "hard", C6_KIND, seed, C6_DRAWING);
}
