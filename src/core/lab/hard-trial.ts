/**
 * The prototype of 上級 with 補充 (DESIGN.md chapter 12), played at `?lab`:
 * two kinds of board to choose between. Neither is a version of the
 * generator: their seed codes are refused, and nothing of a play is saved.
 * Remove this folder once the choice is made.
 */
import {
  C2_KINDS,
  type RefillingKind,
  generateRefilling,
} from "../generator-c2";
import { type Puzzle } from "../model";

export type TrialId = "a" | "b";

export const TRIAL_KINDS: Readonly<Record<TrialId, RefillingKind>> = {
  a: C2_KINDS.normal,
  b: { ...C2_KINDS.normal, sets: 24 },
};

export function generateTrial(id: TrialId, seed: string): Puzzle {
  return generateRefilling(`lab-${id}`, "hard", TRIAL_KINDS[id], seed);
}
