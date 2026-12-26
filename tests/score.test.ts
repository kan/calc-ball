import { expect, it } from "vitest";
import { scoreOf } from "../src/core/score";

const perfect = { elapsedSeconds: 120, hintsUsed: 0, missCount: 0 };

it("gives 4,000 for two minutes without a hint or a miss", () => {
  expect(scoreOf(perfect)).toBe(4000);
});

it("adds the points for no hint only without any", () => {
  expect(scoreOf({ ...perfect, hintsUsed: 1 })).toBe(3000);
  expect(scoreOf({ ...perfect, hintsUsed: 5 })).toBe(3000);
});

it("counts each miss as five seconds more", () => {
  const missed = scoreOf({ ...perfect, missCount: 3 });
  expect(missed).toBe(scoreOf({ ...perfect, elapsedSeconds: 135 }));
  expect(missed).toBe(3666);
});

it("takes a clear in no time as one second", () => {
  expect(scoreOf({ ...perfect, elapsedSeconds: 0 })).toBe(361_000);
  expect(scoreOf({ ...perfect, elapsedSeconds: 1 })).toBe(361_000);
});

it("gives none where the misses were not counted", () => {
  expect(scoreOf({ ...perfect, missCount: undefined })).toBeUndefined();
});
