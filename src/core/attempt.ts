/**
 * One try at a puzzle and what it used, recorded with the clear
 * (DESIGN.md 15.4). Going back to the start keeps the attempt; only a new
 * board starts another one.
 */
import { type HintStage } from "./hint";

export interface Attempt {
  /** A UUID; the key of the local result and, later, of the upload. */
  readonly playId: string;
  /** When the board was first shown, in epoch milliseconds. */
  readonly startedAt: number;
  readonly hintsUsed: number;
  /** 0 for none; only ever raised. */
  readonly maxHintStage: 0 | HintStage;
  readonly undoCount: number;
  readonly resetCount: number;
}

export function newAttempt(playId: string, startedAt: number): Attempt {
  return {
    playId,
    startedAt,
    hintsUsed: 0,
    maxHintStage: 0,
    undoCount: 0,
    resetCount: 0,
  };
}

/** Records a hint stage; a later stage of the same hint is not a new hint. */
export function withHintStage(
  attempt: Attempt,
  stage: HintStage,
  isNewHint: boolean,
): Attempt {
  return {
    ...attempt,
    hintsUsed: attempt.hintsUsed + (isNewHint ? 1 : 0),
    maxHintStage: stage > attempt.maxHintStage ? stage : attempt.maxHintStage,
  };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export function isPlayId(value: unknown): value is string {
  return typeof value === "string" && UUID.test(value);
}

export function isCount(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

/** Checks the attempt fields of a saved record; undefined if any is off. */
export function parseAttempt(
  value: Readonly<Record<string, unknown>>,
): Attempt | undefined {
  const { playId, startedAt, hintsUsed, maxHintStage, undoCount, resetCount } =
    value;
  if (
    !isPlayId(playId) ||
    !isCount(startedAt) ||
    !isCount(hintsUsed) ||
    !isCount(maxHintStage) ||
    maxHintStage > 3 ||
    hintsUsed > 0 !== maxHintStage > 0 ||
    !isCount(undoCount) ||
    !isCount(resetCount)
  ) {
    return undefined;
  }
  return {
    playId,
    startedAt,
    hintsUsed,
    maxHintStage: maxHintStage as Attempt["maxHintStage"],
    undoCount,
    resetCount,
  };
}
