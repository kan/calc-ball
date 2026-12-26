import { describe, expect, it } from "vitest";
import { newAttempt, withMiss } from "../src/core/attempt";
import {
  CURRENT_GAME_KEY,
  type CurrentGame,
  loadCurrentGame,
  parseGame,
  saveCurrentGame,
  serializeGame,
} from "../src/core/current-game";
import { generatePuzzle } from "../src/core/generator";
import {
  type PlayBoard,
  newBoard,
  redo,
  restart,
  reveal,
  takeOff,
  undo,
} from "../src/core/play";
import { openMoves } from "../src/core/rules";
import { solveBoard } from "../src/core/solver";
import { MemoryStorage, PLAY_ID } from "./helpers";

const puzzle = generatePuzzle("save", "easy", "c1");
/** Its target is hidden. */
const hard = generatePuzzle("save", "hard", "c5");
const shown = generatePuzzle("save", "hard");

/** The first sets of a clear. */
function take(count: number, of = puzzle) {
  return solveBoard(of, [], of.target)!
    .slice(0, count)
    .reduce(takeOff, newBoard());
}

function game(board: PlayBoard, finished = false, of = puzzle): CurrentGame {
  return {
    puzzle: of,
    board,
    attempt: { ...newAttempt(PLAY_ID, 1000), undoCount: 2 },
    timer: { status: finished ? "finished" : "ready", elapsedMs: 4200 },
  };
}

/** Saved and read back as JSON. */
function roundTrip(saved: CurrentGame): CurrentGame | undefined {
  return parseGame(JSON.parse(JSON.stringify(serializeGame(saved, 9000))));
}

describe("the saved game (DATA_CONTRACT.md)", () => {
  it.each([
    ["untouched", game(newBoard())],
    ["in play", game(undo(take(3)))],
    ["all taken back", game(restart(take(3)))],
    ["cleared", game(take(6), true)],
    ["hidden target, untouched", game(newBoard(), false, hard)],
    ["hidden target, in play", game(take(2, hard), false, hard)],
    ["hidden target, taken back", game(restart(take(2, hard)), false, hard)],
    ["hidden target, redone", game(redo(restart(take(2, hard))), false, hard)],
    ["上級 with its target shown", game(take(3, shown), false, shown)],
    ["the answer shown", game(reveal(take(2, hard)), false, hard)],
  ])("comes back the same: %s", (_, saved) => {
    expect(roundTrip(saved)).toEqual(saved);
  });

  it("keeps a wrong provisional target", () => {
    const wrong = Array.from({ length: 60 }, (_, i) => i + 1)
      .filter((target) => target !== hard.target)
      .flatMap((target) => openMoves(hard, [], target))[0];
    const board = takeOff(newBoard(), wrong);
    const saved = game(board, false, hard);
    expect(serializeGame(saved, 0).provisionalTarget).not.toBe(hard.target);
    expect(roundTrip(saved)).toEqual(saved);
  });

  it("reads a game from before misses were counted, and leaves it so", () => {
    const { missCount: _, ...old } = serializeGame(game(take(2)), 0);
    const attempt = parseGame(JSON.parse(JSON.stringify(old)))!.attempt;
    expect(attempt).not.toHaveProperty("missCount");
    expect(withMiss(attempt)).toEqual(attempt);
    expect(withMiss(withMiss(newAttempt(PLAY_ID, 0))).missCount).toBe(2);
  });

  it("saves a running clock as waiting on READY", () => {
    const running: CurrentGame = {
      ...game(take(1)),
      timer: { status: "running", elapsedMs: 1000, activeSince: 5000 },
    };
    expect(roundTrip(running)?.timer).toEqual({
      status: "ready",
      elapsedMs: 5000,
    });
  });

  const good = () =>
    JSON.parse(JSON.stringify(serializeGame(game(take(2)), 0))) as Record<
      string,
      any
    >;

  it.each<[string, (saved: Record<string, any>) => void]>([
    ["another version", (s) => (s.version = 2)],
    ["a number out of range", (s) => (s.puzzle.numbers[11] = 61)],
    ["numbers out of order", (s) => s.puzzle.numbers.reverse()],
    ["another target", (s) => (s.puzzle.target = (s.puzzle.target % 10) + 6)],
    ["another difficulty", (s) => (s.puzzle.difficulty = "hard")],
    ["a board of another size", (s) => (s.puzzle.seedCode = "CALC:c1:hard:x")],
    ["a set twice", (s) => s.moves.push(s.moves[0])],
    ["a set of other bubbles", (s) => (s.moves[0] = [0, 12, 1])],
    ["a set that is not one", (s) => (s.moves[0] = [1, 2])],
    ["sets that are not lists", (s) => (s.moves = [null])],
    ["a redo that does not fit", (s) => (s.redo = [s.moves[0]])],
    ["finished with bubbles left", (s) => (s.timer.status = "finished")],
    ["a running clock", (s) => (s.timer.status = "running")],
    ["an answer shown that was never hidden", (s) => (s.revealed = true)],
    ["a provisional target there", (s) => (s.provisionalTarget = 10)],
    ["a bad play id", (s) => (s.playId = "me")],
    ["a stage without a hint", (s) => (s.maxHintStage = 1)],
    ["misses that are no count", (s) => (s.missCount = -1)],
  ])("refuses %s", (_, spoil) => {
    expect(parseGame(good())).toBeDefined();
    const saved = good();
    spoil(saved);
    expect(parseGame(saved)).toBeUndefined();
  });

  describe("where bubbles wait", () => {
    const refilled = generatePuzzle("save", "normal", "c2");
    const moves = solveBoard(refilled, [], refilled.target)!;
    const taken = moves.slice(0, 9).reduce(takeOff, newBoard());
    const saved = (board: PlayBoard, finished = false) =>
      JSON.parse(
        JSON.stringify(serializeGame(game(board, finished, refilled), 0)),
      ) as Record<string, any>;

    it("comes back the same", () => {
      const cleared = moves.reduce(takeOff, newBoard());
      for (const [board, finished] of [
        [newBoard(), false],
        [undo(taken, 4), false],
        [cleared, true],
      ] as const) {
        const before = game(board, finished, refilled);
        expect(roundTrip(before)).toEqual(before);
      }
    });

    it.each<[string, (saved: Record<string, any>) => void]>([
      ["no order", (s) => delete s.puzzle.refill],
      ["a short order", (s) => s.puzzle.refill.order.pop()],
      ["another capacity", (s) => (s.puzzle.refill.capacity = 27)],
      ["a set taken off before it was out", (s) => s.moves.reverse()],
      [
        "the version that has every bubble out",
        (s) => {
          s.puzzle.generatorVersion = "c1";
          s.puzzle.seedCode = "CALC:c1:normal:save";
        },
      ],
    ])("refuses %s", (_, spoil) => {
      const value = saved(taken);
      expect(parseGame(value)).toBeDefined();
      spoil(value);
      expect(parseGame(value)).toBeUndefined();
    });
  });

  it("still reads a 中級 board saved before bubbles waited", () => {
    const old = game(newBoard(), false, generatePuzzle("save", "normal", "c1"));
    expect(serializeGame(old, 0).puzzle).not.toHaveProperty("refill");
    expect(roundTrip(old)).toEqual(old);
  });

  it("refuses a hidden target whose provisional one is missing", () => {
    const saved = serializeGame(game(take(2, hard), false, hard), 0);
    expect(parseGame(saved)).toBeDefined();
    expect(parseGame({ ...saved, provisionalTarget: null })).toBeUndefined();
  });

  it("sets a broken value aside, so a new game can start", () => {
    const storage = new MemoryStorage();
    storage.setItem(CURRENT_GAME_KEY, "{broken");
    expect(loadCurrentGame(storage)).toBeUndefined();
    expect(storage.getItem(`${CURRENT_GAME_KEY}.corrupt`)).toBe("{broken");
    expect(saveCurrentGame(storage, game(take(1)), 0)).toBe(true);
    expect(loadCurrentGame(storage)).toEqual(game(take(1)));
  });

  it("goes on when the storage refuses", () => {
    const refusing = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    };
    expect(loadCurrentGame(refusing)).toBeUndefined();
    expect(saveCurrentGame(refusing, game(take(1)), 0)).toBe(false);
  });
});
