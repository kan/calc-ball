/**
 * Generator c4: 上級 whose hidden target is not given away by a glance at the
 * operators and the large numbers (DESIGN.md 13.2 and 14.1). The boards are
 * put together as c2 does, from other sets. Once released it is frozen.
 */
import { drawFormula, smallFactors } from "./generator-c1";
import {
  type RefillingKind,
  type SetDrawing,
  generateRefilling,
} from "./generator-c2";
import {
  MAX_NUMBER,
  OPERATORS,
  type Operator,
  type Puzzle,
  type TargetRange,
} from "./model";
import { type RandomSource, randomInt, shuffled } from "./random";

export const C4 = "c4";

export const C4_KIND: RefillingKind = {
  sets: 24,
  capacity: 24,
  minTrapPercent: 25,
  maxTrapPercent: 100,
};

export const C4_TARGETS: TargetRange = { min: 6, max: 20 };

/** The most × and the most ÷ on a board; one of each at least. */
const MAX_TIMES = 3;
const MAX_DIVISIONS = 3;
/** What a subtraction takes away, at least. */
const MIN_TAKEN = 10;
/** ÷ is by 2 to this, as far as the numbers go. */
const MAX_DIVISOR = 4;

/**
 * One to three × whatever the target, but for one without factors, which has
 * 1 × target only: a single × does not tell which kind it is. As few ÷, so
 * that the multiples of the target do not stand out.
 */
function drawC4Operators(
  count: number,
  target: number,
  random: RandomSource,
): Operator[] {
  const times =
    smallFactors(target).length > 0 ? 1 + randomInt(random, MAX_TIMES) : 1;
  const divisions = 1 + randomInt(random, MAX_DIVISIONS);
  const operators: Operator[] = [...OPERATORS];
  for (let i = 1; i < times; i += 1) operators.push("×");
  for (let i = 1; i < divisions; i += 1) operators.push("÷");
  while (operators.length < count) {
    operators.push(randomInt(random, 2) === 0 ? "+" : "−");
  }
  return shuffled(operators, random);
}

const C4_DRAWING: SetDrawing = {
  target: (random) =>
    C4_TARGETS.min + randomInt(random, C4_TARGETS.max - C4_TARGETS.min + 1),
  operators: drawC4Operators,
  formula(target, operator, random) {
    if (operator === "−") {
      // Large numbers that no ÷ explains.
      const most = MAX_NUMBER - target;
      const small = MIN_TAKEN + randomInt(random, most - MIN_TAKEN + 1);
      return { large: target + small, operator, small };
    }
    if (operator === "÷") {
      const most = Math.min(MAX_DIVISOR, Math.floor(MAX_NUMBER / target));
      const small = 2 + randomInt(random, most - 1);
      return { large: target * small, operator, small };
    }
    return drawFormula(target, operator, random);
  },
};

export function generateC4(seed: string): Puzzle {
  return generateRefilling(C4, "hard", C4_KIND, seed, C4_DRAWING);
}
