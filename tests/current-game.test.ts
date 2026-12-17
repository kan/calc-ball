import { describe, expect, it } from "vitest";
import { newAttempt } from "../src/core/attempt";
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
import {
  bubblesFor,
  formulasFor,
  fullPool,
  remainingBubbles,
} from "../src/core/rules";
import { solve } from "../src/core/solver";
import { MemoryStorage, PLAY_ID } from "./helpers";

const puzzle = generatePuzzle("save", "easy");
const solution = solve(fullPool(puzzle), puzzle.target)!;

function take(count: number, mode: "normal" | "provisional" = "normal") {
  return solution.slice(0, count).reduce((board, formula) => {
    const ids = remainingBubbles(puzzle, board.moves);
    return takeOff(board, bubblesFor(puzzle, ids, formula)!);
  }, newBoard(mode));
}

function game(board: PlayBoard, finished = false): CurrentGame {
  return {
    puzzle,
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
    ["untouched", game(newBoard("normal"))],
    ["in play", game(undo(take(3)))],
    ["all taken back", game(restart(take(3)))],
    ["cleared", game(take(8), true)],
    ["provisional, untouched", game(newBoard("provisional"))],
    ["provisional, in play", game(take(2, "provisional"))],
    ["provisional, taken back", game(restart(take(2, "provisional")))],
    ["provisional, redone", game(redo(restart(take(2, "provisional"))))],
    ["the answer shown", game(reveal(take(2, "provisional")))],
  ])("comes back the same: %s", (_, saved) => {
    expect(roundTrip(saved)).toEqual(saved);
  });

  it("keeps a wrong provisional target", () => {
    const pool = fullPool(puzzle);
    const wrong = Array.from({ length: 60 }, (_, i) => i + 1)
      .filter((target) => target !== puzzle.target)
      .flatMap((target) => formulasFor(pool, target))[0];
    const ids = remainingBubbles(puzzle, []);
    const board = takeOff(
      newBoard("provisional"),
      bubblesFor(puzzle, ids, wrong)!,
    );
    const saved = game(board);
    expect(serializeGame(saved, 0).provisionalTarget).not.toBe(puzzle.target);
    expect(roundTrip(saved)).toEqual(saved);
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
    ["a number out of range", (s) => (s.puzzle.numbers[15] = 61)],
    ["numbers out of order", (s) => s.puzzle.numbers.reverse()],
    ["another target", (s) => (s.puzzle.target = (s.puzzle.target % 10) + 6)],
    ["another difficulty", (s) => (s.puzzle.difficulty = "hard")],
    ["a board of another size", (s) => (s.puzzle.seedCode = "CALC:c1:hard:x")],
    ["a set twice", (s) => s.moves.push(s.moves[0])],
    ["a set of other bubbles", (s) => (s.moves[0] = [0, 16, 1])],
    ["a set that is not one", (s) => (s.moves[0] = [1, 2])],
    ["sets that are not lists", (s) => (s.moves = [null])],
    ["a redo that does not fit", (s) => (s.redo = [s.moves[0]])],
    ["finished with bubbles left", (s) => (s.timer.status = "finished")],
    ["a running clock", (s) => (s.timer.status = "running")],
    ["a target shown in the normal mode", (s) => (s.revealed = true)],
    ["a provisional target there", (s) => (s.provisionalTarget = 10)],
    ["a missing provisional target", (s) => (s.mode = "provisional")],
    ["a bad play id", (s) => (s.playId = "me")],
    ["a stage without a hint", (s) => (s.maxHintStage = 1)],
  ])("refuses %s", (_, spoil) => {
    expect(parseGame(good())).toBeDefined();
    const saved = good();
    spoil(saved);
    expect(parseGame(saved)).toBeUndefined();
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
