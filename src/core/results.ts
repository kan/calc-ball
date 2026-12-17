/**
 * The clear history kept on the device (DESIGN.md 15.1, docs/DATA_CONTRACT.md
 * 「ローカル保存」) and the records made from it. There is no score yet: its
 * `K` is undecided (DESIGN.md chapter 17), and it can be worked out later
 * from the time and the hints kept here.
 */
import { type Attempt, isCount, isPlayId, parseAttempt } from "./attempt";
import { type Difficulty, type Mode, type Move, isMode } from "./model";
import { encodeSeedCode, parseSavedSeedCode } from "./seed-code";
import {
  type KeyValueStorage,
  backupCorruptValue,
  isRecord,
  readJson,
  writeJson,
} from "./storage";

export const RESULTS_KEY = "calc-ball.results.v1";
export const USER_ID_KEY = "calc-ball.user-id";

/** What a play needs to know about its puzzle. */
export interface PlayedPuzzle {
  readonly seedCode: string;
  readonly generatorVersion: string;
  readonly difficulty: Difficulty;
  readonly mode: Mode;
}

/**
 * An attempt enters the history with the first set taken off, so a board
 * skipped untouched is not a play.
 */
export interface PlayInProgress extends PlayedPuzzle {
  readonly status: "in-progress";
  readonly playId: string;
  readonly startedAt: number;
}

/** Holds what `POST /api/plays` will ask for (docs/DATA_CONTRACT.md). */
export interface CompletedPlay extends PlayedPuzzle, Attempt {
  readonly status: "completed";
  readonly revealed: boolean;
  readonly completedAt: number;
  readonly elapsedSeconds: number;
  readonly moves: readonly Move[];
}

export type PlayResult = PlayInProgress | CompletedPlay;

export interface ResultHistory {
  readonly version: 1;
  /** The local anonymous ID; not an account and proves nothing. */
  readonly userId: string;
  /** Oldest first. */
  readonly plays: readonly PlayResult[];
}

export function emptyHistory(userId: string): ResultHistory {
  return { version: 1, userId, plays: [] };
}

/** Adds the attempt as a play; an attempt already there is left alone. */
export function startPlay(
  history: ResultHistory,
  puzzle: PlayedPuzzle,
  { playId, startedAt }: Pick<Attempt, "playId" | "startedAt">,
): ResultHistory {
  if (history.plays.some((play) => play.playId === playId)) return history;
  const play: PlayInProgress = {
    ...puzzle,
    status: "in-progress",
    playId,
    startedAt,
  };
  return { ...history, plays: [...history.plays, play] };
}

/**
 * Records the clear. A play already completed stays as it was, so a reload
 * of a cleared board does not record it twice.
 */
export function finishPlay(
  history: ResultHistory,
  puzzle: PlayedPuzzle,
  attempt: Attempt,
  clear: Pick<
    CompletedPlay,
    "revealed" | "completedAt" | "elapsedSeconds" | "moves"
  >,
): ResultHistory {
  const started = startPlay(history, puzzle, attempt);
  const existing = started.plays.find((play) => play.playId === attempt.playId);
  if (existing?.status === "completed") return history;
  const completed: CompletedPlay = {
    ...puzzle,
    ...attempt,
    ...clear,
    status: "completed",
  };
  return {
    ...started,
    plays: started.plays.map((play) =>
      play.playId === attempt.playId ? completed : play,
    ),
  };
}

// --- records ------------------------------------------------------------------

export interface RecordFilter {
  readonly difficulty: Difficulty;
  readonly mode: Mode;
}

export interface RecordSummary {
  /** Attempts in the history, cleared or not. */
  readonly plays: number;
  readonly clears: number;
  readonly averageSeconds?: number;
  readonly averageHints?: number;
  /** The fastest clear, leaving out those that looked at the answer. */
  readonly fastest?: CompletedPlay;
}

function matching(
  history: ResultHistory,
  { difficulty, mode }: RecordFilter,
): PlayResult[] {
  return history.plays.filter(
    (play) => play.difficulty === difficulty && play.mode === mode,
  );
}

export function summarize(
  history: ResultHistory,
  filter: RecordFilter,
): RecordSummary {
  const plays = matching(history, filter);
  const clears = plays.filter(
    (play): play is CompletedPlay => play.status === "completed",
  );
  const average = (value: (play: CompletedPlay) => number) =>
    clears.length === 0
      ? undefined
      : clears.reduce((sum, play) => sum + value(play), 0) / clears.length;
  return {
    plays: plays.length,
    clears: clears.length,
    averageSeconds: average((play) => play.elapsedSeconds),
    averageHints: average((play) => play.hintsUsed),
    fastest: clears
      .filter((play) => !play.revealed)
      .reduce<CompletedPlay | undefined>(
        (best, play) =>
          !best || play.elapsedSeconds < best.elapsedSeconds ? play : best,
        undefined,
      ),
  };
}

/** The newest plays first. */
export function recentPlays(
  history: ResultHistory,
  filter: RecordFilter,
  limit: number,
): PlayResult[] {
  return matching(history, filter)
    .sort((a, b) => b.startedAt - a.startedAt)
    .slice(0, limit);
}

// --- storage ------------------------------------------------------------------

function isMoves(value: unknown): value is Move[] {
  return (
    Array.isArray(value) &&
    value.every(
      (move) => Array.isArray(move) && move.length === 3 && move.every(isCount),
    )
  );
}

function parsePlay(value: unknown): PlayResult | undefined {
  if (!isRecord(value)) return undefined;
  const { mode, status, playId, startedAt } = value;
  const code = parseSavedSeedCode(value);
  if (!code || !isMode(mode) || !isPlayId(playId) || !isCount(startedAt)) {
    return undefined;
  }
  const puzzle = {
    seedCode: encodeSeedCode(code),
    generatorVersion: code.version,
    difficulty: code.difficulty,
    mode,
  };
  if (status === "in-progress") {
    return { ...puzzle, status, playId, startedAt };
  }
  const attempt = parseAttempt(value);
  const { revealed, completedAt, elapsedSeconds, moves } = value;
  if (
    status !== "completed" ||
    !attempt ||
    typeof revealed !== "boolean" ||
    !isCount(completedAt) ||
    !isCount(elapsedSeconds) ||
    !isMoves(moves)
  ) {
    return undefined;
  }
  return {
    ...puzzle,
    ...attempt,
    status,
    revealed,
    completedAt,
    elapsedSeconds,
    moves,
  };
}

/**
 * Plays that cannot be read (say, of a generator version an old cached page
 * does not know) are left out, so that one of them does not cost the rest.
 */
function parseHistory(value: unknown): ResultHistory | undefined {
  if (!isRecord(value)) return undefined;
  const { version, userId, plays } = value;
  if (version !== 1 || !isPlayId(userId) || !Array.isArray(plays)) {
    return undefined;
  }
  const parsed: PlayResult[] = [];
  const ids = new Set<string>();
  for (const item of plays) {
    const play = parsePlay(item);
    if (!play || ids.has(play.playId)) continue;
    ids.add(play.playId);
    parsed.push(play);
  }
  return { version: 1, userId, plays: parsed };
}

/**
 * The history with the anonymous local user ID, both made on first use. The
 * history's own ID wins over a separately saved one. Without storage both
 * last only for this session.
 */
export function loadResultHistory(
  storage: KeyValueStorage | undefined,
  createId: () => string,
): ResultHistory {
  const history =
    storage &&
    readJson(storage, RESULTS_KEY, (value) => {
      const parsed = parseHistory(value);
      // The next save drops the plays left out: keep what was there.
      if (
        parsed &&
        parsed.plays.length < (value as ResultHistory).plays.length
      ) {
        backupCorruptValue(storage, RESULTS_KEY, JSON.stringify(value));
      }
      return parsed;
    });
  const savedId = storage && readUserId(storage);
  const userId = history?.userId ?? savedId ?? createId();
  if (storage && savedId !== userId) {
    try {
      storage.setItem(USER_ID_KEY, userId);
    } catch {
      // Play goes on; the ID just does not outlive the session.
    }
  }
  return history ?? emptyHistory(userId);
}

export function saveResultHistory(
  storage: KeyValueStorage,
  history: ResultHistory,
): boolean {
  return writeJson(storage, RESULTS_KEY, history);
}

function readUserId(storage: KeyValueStorage): string | undefined {
  try {
    const saved = storage.getItem(USER_ID_KEY);
    return isPlayId(saved) ? saved : undefined;
  } catch {
    return undefined;
  }
}
