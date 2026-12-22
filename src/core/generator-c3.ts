/**
 * Generator c3: 初級 and 上級 in the sizes chosen by playing (DESIGN.md
 * chapter 12). The boards are made just as c2 makes them. Once released it
 * is frozen, as c1 and c2 are.
 */
import { type RefillingKind, generateRefilling } from "./generator-c2";
import { type Puzzle } from "./model";

export const C3 = "c3";

export const C3_KINDS: Readonly<Record<"easy" | "hard", RefillingKind>> = {
  easy: { sets: 10, capacity: 24, minTrapPercent: 0, maxTrapPercent: 15 },
  hard: { sets: 24, capacity: 24, minTrapPercent: 25, maxTrapPercent: 100 },
};

export function generateC3(
  seed: string,
  difficulty: keyof typeof C3_KINDS,
): Puzzle {
  return generateRefilling(C3, difficulty, C3_KINDS[difficulty], seed);
}
