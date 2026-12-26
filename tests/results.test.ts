import { describe, expect, it } from "vitest";
import { newAttempt, withHintStage } from "../src/core/attempt";
import { type Move } from "../src/core/model";
import {
  type PlayedPuzzle,
  type ResultHistory,
  RESULTS_KEY,
  USER_ID_KEY,
  emptyHistory,
  finishPlay,
  loadResultHistory,
  recentPlays,
  saveResultHistory,
  startPlay,
  summarize,
} from "../src/core/results";
import { currentGeneratorVersion } from "../src/core/generator";
import { MemoryStorage } from "./helpers";

const id = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const played: PlayedPuzzle = {
  seedCode: "CALC:c3:easy:abc",
  generatorVersion: "c3",
  difficulty: "easy",
};
const moves: Move[] = [[2, 4, 1]];

function cleared(
  history: ResultHistory,
  n: number,
  elapsedSeconds: number,
  puzzle: PlayedPuzzle = played,
  revealed = false,
) {
  return finishPlay(history, puzzle, newAttempt(id(n), n), {
    revealed,
    completedAt: n + 1,
    elapsedSeconds,
    moves,
  });
}

describe("the history", () => {
  it("records a play once, then its clear once", () => {
    const attempt = newAttempt(id(1), 5);
    const started = startPlay(emptyHistory(id(0)), played, attempt);
    expect(startPlay(started, played, attempt)).toBe(started);
    const done = cleared(started, 1, 30);
    expect(done.plays).toHaveLength(1);
    expect(done.plays[0]).toMatchObject({ status: "completed", moves });
    expect(cleared(done, 1, 10)).toBe(done);
  });

  it("is kept per difficulty", () => {
    let history = cleared(emptyHistory(id(0)), 1, 60);
    history = cleared(history, 2, 40);
    history = startPlay(history, played, newAttempt(id(3), 3));
    const hard = {
      ...played,
      generatorVersion: currentGeneratorVersion("hard"),
      difficulty: "hard",
    } as const;
    history = cleared(history, 4, 20, hard, true);
    history = cleared(history, 5, 90, hard);

    expect(summarize(history, "easy")).toMatchObject({
      plays: 3,
      clears: 2,
      averageSeconds: 50,
      averageHints: 0,
      fastest: { playId: id(2) },
    });
    // Looking at the answer does not make a record.
    expect(summarize(history, "hard").fastest?.playId).toBe(id(5));
    expect(summarize(history, "normal")).toMatchObject({
      plays: 0,
      clears: 0,
      fastest: undefined,
    });
    expect(recentPlays(history, "easy", 2).map((p) => p.playId)).toEqual([
      id(3),
      id(2),
    ]);
  });

  it("finds the best score, not always that of the fastest", () => {
    const clear = (n: number, elapsedSeconds: number, missCount?: number) =>
      finishPlay(
        emptyHistory(id(0)),
        played,
        { ...newAttempt(id(n), n), missCount },
        { revealed: false, completedAt: n + 1, elapsedSeconds, moves },
      ).plays[0];
    const old = clear(1, 20);
    const history = (...plays: ResultHistory["plays"]) => ({
      ...emptyHistory(id(0)),
      plays,
    });
    expect(summarize(history(old), "easy").bestScore).toBeUndefined();
    const summary = summarize(
      history(old, clear(2, 30, 4), clear(3, 40, 0)),
      "easy",
    );
    expect(summary.fastest?.playId).toBe(id(1));
    expect(summary.bestScore).toBe(10_000);
  });

  it("compares times only among the boards made now", () => {
    const short = {
      ...played,
      generatorVersion: "c1",
      difficulty: "normal",
    } as const;
    const long = { ...short, generatorVersion: "c2" };
    let history = cleared(emptyHistory(id(0)), 1, 60, short);
    expect(summarize(history, "normal")).toMatchObject({
      plays: 1,
      clears: 1,
      averageSeconds: undefined,
      fastest: undefined,
    });
    history = cleared(history, 2, 200, long);
    expect(summarize(history, "normal")).toMatchObject({
      plays: 2,
      clears: 2,
      averageSeconds: 200,
      fastest: { playId: id(2) },
    });
    expect(recentPlays(history, "normal", 5)).toHaveLength(2);
  });

  it("comes back from storage with its owner", () => {
    const storage = new MemoryStorage();
    const empty = loadResultHistory(storage, () => id(7));
    expect(storage.getItem(USER_ID_KEY)).toBe(id(7));
    const history = startPlay(
      cleared(empty, 1, 30),
      played,
      newAttempt(id(2), 2),
    );
    saveResultHistory(storage, history);
    expect(loadResultHistory(storage, () => id(8))).toEqual(history);
  });

  it("starts empty on a broken value, setting it aside", () => {
    const storage = new MemoryStorage();
    const broken = JSON.stringify({
      version: 1,
      userId: id(7),
      plays: [{ playId: id(1) }],
    });
    storage.setItem(RESULTS_KEY, broken);
    expect(loadResultHistory(storage, () => id(8)).plays).toEqual([]);
    expect(storage.getItem(`${RESULTS_KEY}.corrupt`)).toBe(broken);
  });

  it("leaves out only the play it cannot read, keeping a copy of all", () => {
    const storage = new MemoryStorage();
    const history = cleared(cleared(emptyHistory(id(7)), 1, 30), 2, 40, played);
    const [first, second] = history.plays;
    const saved = JSON.stringify({
      ...history,
      plays: [
        first,
        { ...second, playId: id(3), seedCode: "CALC:c9:easy:x" },
        second,
      ],
    });
    storage.setItem(RESULTS_KEY, saved);
    expect(loadResultHistory(storage, () => id(8))).toEqual(history);
    expect(storage.getItem(`${RESULTS_KEY}.corrupt`)).toBe(saved);
  });

  it("works without storage", () => {
    expect(loadResultHistory(undefined, () => id(9))).toEqual(
      emptyHistory(id(9)),
    );
  });
});

describe("the hints of an attempt", () => {
  it("counts a hint once and keeps its furthest stage", () => {
    let attempt = newAttempt(id(1), 0);
    attempt = withHintStage(attempt, 1, true);
    attempt = withHintStage(attempt, 2, false);
    expect(attempt).toMatchObject({ hintsUsed: 1, maxHintStage: 2 });
    attempt = withHintStage(attempt, 1, true);
    expect(attempt).toMatchObject({ hintsUsed: 2, maxHintStage: 2 });
  });
});
