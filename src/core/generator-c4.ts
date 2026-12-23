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

/** What a subtraction takes away, at least. */
const MIN_TAKEN = 10;
/** ÷ is by 2 to this, as far as the numbers go. */
const MAX_DIVISOR = 4;

interface Between {
  readonly min: number;
  readonly max: number;
}

function drawBetween({ min, max }: Between, random: RandomSource): number {
  return min + randomInt(random, max - min + 1);
}

/** How many × and ÷ there are; the rest are + and −. */
interface OperatorLimits {
  /** A target without factors has 1 × target only, and once. */
  readonly times: Between;
  readonly divisions: Between;
}

function drawLimitedOperators(
  limits: OperatorLimits,
  count: number,
  target: number,
  random: RandomSource,
): Operator[] {
  const times =
    smallFactors(target).length > 0 ? drawBetween(limits.times, random) : 1;
  const divisions = drawBetween(limits.divisions, random);
  const operators: Operator[] = [...OPERATORS];
  for (let i = 1; i < times; i += 1) operators.push("×");
  for (let i = 1; i < divisions; i += 1) operators.push("÷");
  while (operators.length < count) {
    operators.push(randomInt(random, 2) === 0 ? "+" : "−");
  }
  return shuffled(operators, random);
}

/** The targets and the numbers, whichever the operators are. */
export const C4_NUMBERS: Pick<SetDrawing, "target" | "formula"> = {
  target: (random) => drawBetween(C4_TARGETS, random),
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

/** How c4 draws the sets, and c5 with other limits. */
export const drawingWith = (limits: OperatorLimits): SetDrawing => ({
  ...C4_NUMBERS,
  operators: (count, target, random) =>
    drawLimitedOperators(limits, count, target, random),
});

/**
 * A single × does not tell a target without factors from the others, and
 * with as few ÷ the multiples of the target do not stand out.
 */
const C4_DRAWING = drawingWith({
  times: { min: 1, max: 3 },
  divisions: { min: 1, max: 3 },
});

export function generateC4(seed: string): Puzzle {
  return generateRefilling(C4, "hard", C4_KIND, seed, C4_DRAWING);
}
