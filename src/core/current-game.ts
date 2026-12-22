/**
 * The board in play, saved so a reload picks it up where it was
 * (docs/DATA_CONTRACT.md 「ローカル保存」). The chosen bubbles, positions
 * and speeds are not saved.
 */
import { type Attempt, isCount, parseAttempt } from "./attempt";
import { boardShapeOf } from "./generator";
import {
  type Move,
  type Puzzle,
  type Refill,
  hidesTarget,
  setCount,
} from "./model";
import { type PlayBoard, isCleared, provisionalTarget } from "./play";
import { type PlayTimer, pauseTimer } from "./play-timer";
import { isFairBoard } from "./puzzle-identity";
import { isWellFormedMove, moveAnswer, movesFit } from "./rules";
import { encodeSeedCode, parseSavedSeedCode } from "./seed-code";
import { type KeyValueStorage, isRecord, readJson, writeJson } from "./storage";

export const CURRENT_GAME_KEY = "calc-ball.current-game.v1";

export interface CurrentGame {
  readonly puzzle: Puzzle;
  readonly board: PlayBoard;
  readonly attempt: Attempt;
  /** Read back never running: a running clock is saved as paused. */
  readonly timer: PlayTimer;
}

interface SavedGame extends Attempt {
  readonly version: 1;
  readonly puzzle: {
    readonly seedCode: string;
    readonly generatorVersion: string;
    readonly difficulty: Puzzle["difficulty"];
    readonly target: number;
    readonly numbers: readonly number[];
    readonly operators: readonly number[];
    /** Only for a board with a queue; others are saved as before it came. */
    readonly refill?: Refill;
  };
  readonly provisionalTarget: number | null;
  readonly revealed: boolean;
  readonly moves: readonly Move[];
  readonly redo: readonly Move[];
  readonly timer: {
    readonly status: "ready" | "finished";
    readonly elapsedMs: number;
  };
}

export function seedCodeOf(puzzle: Puzzle): string {
  return encodeSeedCode({
    version: puzzle.generatorVersion,
    difficulty: puzzle.difficulty,
    seed: puzzle.seed,
  });
}

/** A running clock is saved as paused at `now`: a reload waits on READY. */
export function serializeGame(game: CurrentGame, now: number): SavedGame {
  const { puzzle, board, attempt } = game;
  const timer = pauseTimer(game.timer, now) as SavedGame["timer"];
  return {
    version: 1,
    puzzle: {
      seedCode: seedCodeOf(puzzle),
      generatorVersion: puzzle.generatorVersion,
      difficulty: puzzle.difficulty,
      target: puzzle.target,
      numbers: puzzle.numbers,
      operators: puzzle.operators,
      ...(puzzle.refill && { refill: puzzle.refill }),
    },
    provisionalTarget: provisionalTarget(puzzle, board) ?? null,
    revealed: board.revealed,
    moves: board.moves,
    redo: board.redo,
    timer: { status: timer.status, elapsedMs: timer.elapsedMs },
    ...attempt,
  };
}

// --- reading ----------------------------------------------------------------

function parsePuzzle(value: unknown): Puzzle | undefined {
  if (!isRecord(value)) return undefined;
  const code = parseSavedSeedCode(value);
  if (!code || !isFairBoard(value)) return undefined;
  const { target, numbers, operators, refill } = value;
  const shape = boardShapeOf(code.version, code.difficulty);
  if (setCount(value) !== shape.sets || refill?.capacity !== shape.capacity) {
    return undefined;
  }
  return {
    generatorVersion: code.version,
    difficulty: code.difficulty,
    seed: code.seed,
    target,
    numbers,
    operators,
    ...(refill && { refill }),
  };
}

function isMoveList(value: unknown): value is Move[] {
  return Array.isArray(value) && value.every((move) => Array.isArray(move));
}

function parseBoard(
  value: Readonly<Record<string, unknown>>,
  puzzle: Puzzle,
): PlayBoard | undefined {
  const { revealed, moves, redo } = value;
  const hides = hidesTarget(puzzle.difficulty);
  if (
    typeof revealed !== "boolean" ||
    (revealed && !hides) ||
    !isMoveList(moves) ||
    !isMoveList(redo)
  ) {
    return undefined;
  }
  // The sets taken off and those to redo are one line of play, all made with
  // one target: the true one, or what the first set of the line gave.
  const line = [...moves, ...[...redo].reverse()];
  if (line.length > 0) {
    if (!isWellFormedMove(puzzle, line[0])) return undefined;
    const target =
      hides && !revealed ? moveAnswer(puzzle, line[0]) : puzzle.target;
    if (target === undefined || target < 1) return undefined;
    if (!movesFit(puzzle, line, target)) return undefined;
  }
  const board: PlayBoard = { revealed, moves, redo };
  return (provisionalTarget(puzzle, board) ?? null) === value.provisionalTarget
    ? board
    : undefined;
}

function parseTimer(value: unknown): PlayTimer | undefined {
  if (!isRecord(value)) return undefined;
  const { status, elapsedMs } = value;
  if ((status !== "ready" && status !== "finished") || !isCount(elapsedMs)) {
    return undefined;
  }
  return { status, elapsedMs };
}

export function parseGame(value: unknown): CurrentGame | undefined {
  if (!isRecord(value) || value.version !== 1) return undefined;
  const puzzle = parsePuzzle(value.puzzle);
  const board = puzzle && parseBoard(value, puzzle);
  const attempt = parseAttempt(value);
  const timer = parseTimer(value.timer);
  if (!puzzle || !board || !attempt || !timer) return undefined;
  // The clock stops exactly when the last bubble goes.
  if (isCleared(puzzle, board) !== (timer.status === "finished")) {
    return undefined;
  }
  return { puzzle, board, attempt, timer };
}

export function loadCurrentGame(
  storage: KeyValueStorage,
): CurrentGame | undefined {
  return readJson(storage, CURRENT_GAME_KEY, parseGame);
}

export function saveCurrentGame(
  storage: KeyValueStorage,
  game: CurrentGame,
  now: number,
): boolean {
  return writeJson(storage, CURRENT_GAME_KEY, serializeGame(game, now));
}
