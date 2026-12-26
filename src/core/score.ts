/**
 * The score of a clear (DESIGN.md 15.4), worked out from what is recorded
 * and never saved, so that the numbers here can still be tuned.
 */
import { type Attempt } from "./attempt";

/** 上級 in 2 minutes, without a hint or a miss, makes 4,000. */
const SPEED_POINTS = 360_000;
const NO_HINT_POINTS = 1000;
/** What a miss adds to the time, for the score only. */
const MISS_SECONDS = 5;

export interface ScoredClear extends Pick<Attempt, "hintsUsed" | "missCount"> {
  readonly elapsedSeconds: number;
}

/** Undefined for a play from before misses were counted. */
export function scoreOf({
  elapsedSeconds,
  hintsUsed,
  missCount,
}: ScoredClear): number | undefined {
  if (missCount === undefined) return undefined;
  const seconds = Math.max(1, elapsedSeconds + MISS_SECONDS * missCount);
  const speed = Math.floor(SPEED_POINTS / seconds);
  return speed + (hintsUsed === 0 ? NO_HINT_POINTS : 0);
}
