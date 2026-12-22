/**
 * The puzzle being played, the clock, the hint and the local records, for
 * the screens. The rules all live in src/core; this only holds the state,
 * calls the core and saves.
 */
import { type Ref, computed, onScopeDispose, ref, shallowRef } from "vue";
import { type Attempt, newAttempt, withHintStage } from "../core/attempt";
import {
  type CurrentGame,
  loadCurrentGame,
  saveCurrentGame,
  seedCodeOf,
} from "../core/current-game";
import { currentGeneratorVersion } from "../core/generator";
import {
  type Hint,
  type HintStage,
  applyHint,
  findHint,
  hintFocus,
  lastStage,
} from "../core/hint";
import { type TrialId, generateTrial } from "../core/lab/hard-trial";
import { type Difficulty, type Move, type Puzzle } from "../core/model";
import * as Play from "../core/play";
import {
  type PlayTimer,
  WAITING_TIMER,
  elapsedTimerSeconds,
  finishTimer,
  pauseTimer,
  startTimer,
} from "../core/play-timer";
import {
  type ResultHistory,
  finishPlay,
  loadResultHistory,
  saveResultHistory,
  startPlay,
} from "../core/results";
import { type SeedCode } from "../core/seed-code";
import { type Settings } from "../core/settings";
import { browserStorage } from "./browser-storage";
import { giveFeedback } from "./feedback";
import { PuzzleGenerator, randomSeed } from "./puzzle-generation";
import { useFormula } from "./use-formula";

/**
 * How often a running clock is saved. Moves, pauses and a hidden page save
 * at once; this only bounds what a crash or a killed tab loses.
 */
const CLOCK_SAVE_MS = 10_000;

/** A UUID; crypto.randomUUID needs a secure context, so fall back. */
function createId(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, "0"));
  return [
    [0, 4],
    [4, 6],
    [6, 8],
    [8, 10],
    [10, 16],
  ]
    .map(([from, to]) => hex.slice(from, to).join(""))
    .join("-");
}

export interface OpenHint {
  readonly hint: Hint;
  readonly stage: HintStage;
}

/** A trial (`?lab`) saves and records nothing. */
export function usePlay(settings: Ref<Settings>, isTrial = false) {
  const storage = isTrial ? undefined : browserStorage();
  const generator = new PuzzleGenerator();
  const puzzle = shallowRef<Puzzle>();
  const board = shallowRef<Play.PlayBoard>(Play.newBoard());
  const attempt = shallowRef<Attempt>();
  const timer = shallowRef<PlayTimer>(WAITING_TIMER);
  const history = shallowRef<ResultHistory>(
    loadResultHistory(storage, createId),
  );
  /** The hint given for this board; kept when closed, until the board changes. */
  const shownHint = shallowRef<OpenHint>();
  const hintOpen = ref(false);
  const openHint = computed(() =>
    hintOpen.value ? shownHint.value : undefined,
  );
  /** Ticks every second while the clock runs, for the time shown. */
  const now = ref(Date.now());
  const loading = ref(false);
  const failure = ref("");
  let clock: ReturnType<typeof setInterval> | undefined;
  let lastSaved = 0;
  /** Only the latest request may replace the board. */
  let latestRequest = 0;
  /** False once a save failed (storage full): only `history` has the plays. */
  let historySaved = true;

  const cleared = computed(
    () =>
      puzzle.value !== undefined && Play.isCleared(puzzle.value, board.value),
  );
  const running = computed(() => timer.value.status === "running");
  /** Whether the board takes moves now. */
  const playable = computed(
    () => puzzle.value !== undefined && running.value && !loading.value,
  );
  /** Whether READY covers the board, as the clock is stopped. */
  const waiting = computed(
    () => puzzle.value !== undefined && timer.value.status === "ready",
  );
  const elapsedSeconds = computed(() =>
    elapsedTimerSeconds(timer.value, now.value),
  );
  const remaining = computed(() =>
    puzzle.value ? Play.remaining(puzzle.value, board.value) : [],
  );
  /** The bubbles on the board, those that can be chosen. */
  const open = computed(() =>
    puzzle.value ? Play.open(puzzle.value, board.value) : [],
  );
  /** 控え: those still to come out, the next first; none on most boards. */
  const queue = computed(() =>
    puzzle.value ? Play.waiting(puzzle.value, board.value) : [],
  );
  /** The target to show and aim at; undefined shows 「？」. */
  const target = computed(
    () => puzzle.value && Play.aimedTarget(puzzle.value, board.value),
  );
  const targetHidden = computed(
    () =>
      puzzle.value !== undefined &&
      Play.isTargetHidden(puzzle.value, board.value),
  );
  const stuck = computed(
    () => puzzle.value !== undefined && Play.isStuck(puzzle.value, board.value),
  );
  const started = computed(() => board.value.moves.length > 0);
  const canUndo = computed(() => playable.value && started.value);
  const canRedo = computed(() => playable.value && board.value.redo.length > 0);
  const seedCode = computed(() =>
    puzzle.value ? seedCodeOf(puzzle.value) : "",
  );
  const focus = computed<ReadonlySet<number>>(
    () =>
      new Set(
        puzzle.value && openHint.value
          ? hintFocus(puzzle.value, openHint.value.hint, openHint.value.stage)
          : [],
      ),
  );

  const formula = useFormula({
    puzzle,
    judge: (move) => Play.judge(puzzle.value!, board.value, move),
    accept: (move) => takeOff(move),
    feedback: (kind) => giveFeedback(kind, settings.value),
  });

  // --- saving ---------------------------------------------------------------

  function save(): void {
    if (!storage || !puzzle.value || !attempt.value) return;
    lastSaved = Date.now();
    const game: CurrentGame = {
      puzzle: puzzle.value,
      board: board.value,
      attempt: attempt.value,
      timer: timer.value,
    };
    saveCurrentGame(storage, game, lastSaved);
  }

  /**
   * Changes the history as saved now, not as read at startup: another tab
   * may have added plays since, and writing the old copy would drop them.
   */
  function updateHistory(
    change: (history: ResultHistory) => ResultHistory,
  ): void {
    const current =
      storage && historySaved
        ? loadResultHistory(storage, () => history.value.userId)
        : history.value;
    const next = change(current);
    if (next !== current && storage) {
      historySaved = saveResultHistory(storage, next);
    }
    history.value = next;
  }

  /** The attempt joins the history with its first set, and again once cleared. */
  function record(): void {
    const current = attempt.value;
    if (!current || !puzzle.value) return;
    const played = {
      seedCode: seedCode.value,
      generatorVersion: puzzle.value.generatorVersion,
      difficulty: puzzle.value.difficulty,
    };
    updateHistory((saved) =>
      cleared.value
        ? finishPlay(saved, played, current, {
            revealed: board.value.revealed,
            completedAt: Date.now(),
            elapsedSeconds: elapsedTimerSeconds(timer.value, Date.now()),
            moves: board.value.moves,
          })
        : startPlay(saved, played, current),
    );
  }

  // --- the clock --------------------------------------------------------------

  function setTimer(next: PlayTimer): void {
    timer.value = next;
    now.value = Date.now();
    if (next.status === "running" && clock === undefined) {
      clock = setInterval(() => {
        now.value = Date.now();
        if (now.value - lastSaved >= CLOCK_SAVE_MS) save();
      }, 1000);
    } else if (next.status !== "running" && clock !== undefined) {
      clearInterval(clock);
      clock = undefined;
    }
  }

  /** READY's OK. */
  function start(): void {
    if (!waiting.value || loading.value) return;
    setTimer(startTimer(timer.value, Date.now()));
  }

  /** Back to READY; the time so far is kept and saved. */
  function pause(): void {
    if (!running.value) return;
    setTimer(pauseTimer(timer.value, Date.now()));
    save();
  }

  onScopeDispose(() => clearInterval(clock));

  // --- boards -----------------------------------------------------------------

  function show(game: CurrentGame): void {
    formula.clear();
    dropHint();
    puzzle.value = game.puzzle;
    board.value = game.board;
    attempt.value = game.attempt;
    setTimer(game.timer);
  }

  /** Picks up the saved board, if there is one. */
  function restore(): boolean {
    const saved = storage && loadCurrentGame(storage);
    if (!saved) return false;
    show(saved);
    // Catch up on a play or a clear the history missed (it saves apart).
    if (started.value) record();
    return true;
  }

  /** Replaces the board; the old one stays when the new one cannot be made. */
  async function replace(make: () => Promise<Puzzle>): Promise<void> {
    latestRequest += 1;
    const request = latestRequest;
    pause();
    loading.value = true;
    failure.value = "";
    try {
      const next = await make();
      if (request !== latestRequest) return;
      show({
        puzzle: next,
        board: Play.newBoard(),
        attempt: newAttempt(createId(), Date.now()),
        timer: WAITING_TIMER,
      });
      save();
    } catch {
      if (request === latestRequest) failure.value = "問題を作れませんでした";
    } finally {
      if (request === latestRequest) loading.value = false;
    }
  }

  function begin({ seed, difficulty, version }: SeedCode): Promise<void> {
    return replace(() => generator.generate(seed, difficulty, version));
  }

  function startTrial(id: TrialId): Promise<void> {
    return replace(async () => {
      // Made on this thread: let the screen show that it is working first.
      await new Promise((resolve) => setTimeout(resolve, 50));
      return generateTrial(id, randomSeed());
    });
  }

  function startNew(difficulty: Difficulty): Promise<void> {
    const version = currentGeneratorVersion(difficulty);
    return begin({ version, difficulty, seed: randomSeed() });
  }

  // --- moves ------------------------------------------------------------------

  /** Every change to the board passes here. */
  function setBoard(next: Play.PlayBoard): void {
    formula.clear();
    dropHint();
    board.value = next;
    save();
  }

  /** A set went, taken off or redone. */
  function advance(next: Play.PlayBoard): void {
    const first = !started.value;
    const last = Play.isCleared(puzzle.value!, next);
    // The clock stops with the move, so that the board is never saved
    // cleared with the clock still open (a save that would not load back).
    if (last) setTimer(finishTimer(timer.value, Date.now()));
    setBoard(next);
    // Before record(), which reads the whole history and would delay it.
    giveFeedback(last ? "clear" : "pop", settings.value);
    if (first || last) record();
  }

  function takeOff(move: Move): void {
    advance(Play.takeOff(board.value, move));
  }

  function count(field: "undoCount" | "resetCount"): void {
    const current = attempt.value!;
    attempt.value = { ...current, [field]: current[field] + 1 };
  }

  function undo(): void {
    if (!canUndo.value) return;
    count("undoCount");
    setBoard(Play.undo(board.value));
  }

  function redo(): void {
    if (canRedo.value) advance(Play.redo(board.value));
  }

  /** 最初から, and 推理し直す while the target is hidden. */
  function restart(): void {
    if (!started.value || cleared.value) return;
    count("resetCount");
    setBoard(Play.restart(board.value));
  }

  /** 答えを見る (DESIGN.md 13.3). */
  function reveal(): void {
    if (!playable.value || !targetHidden.value) return;
    count("resetCount");
    setBoard(Play.reveal(board.value));
  }

  // --- hints ------------------------------------------------------------------

  function showHint(hint: Hint, stage: HintStage): void {
    attempt.value = withHintStage(attempt.value!, stage, stage === 1);
    shownHint.value = { hint, stage };
    hintOpen.value = true;
    save();
  }

  /**
   * The hint button: a new hint, the closed one again (which is not counted
   * twice), or the open one's next stage. Stage 3 does what the hint said;
   * undo takes it back.
   */
  function requestHint(): void {
    if (!playable.value || !puzzle.value) return;
    const shown = shownHint.value;
    if (!shown) {
      const hint = findHint(puzzle.value, board.value);
      if (hint) showHint(hint, 1);
      return;
    }
    if (!hintOpen.value) {
      hintOpen.value = true;
      return;
    }
    const { hint } = shown;
    if (shown.stage >= lastStage(hint)) return;
    const stage = (shown.stage + 1) as HintStage;
    showHint(hint, stage);
    const next = stage === 3 ? applyHint(board.value, hint) : undefined;
    if (!next) return;
    if (hint.kind === "dead") {
      count(hint.wrongTarget ? "resetCount" : "undoCount");
      setBoard(next);
    } else advance(next);
  }

  /** The board changed: the next hint is another one. */
  function dropHint(): void {
    shownHint.value = undefined;
    hintOpen.value = false;
  }

  function closeHint(): void {
    hintOpen.value = false;
  }

  return {
    puzzle,
    board,
    attempt,
    history,
    formula,
    openHint,
    focus,
    loading,
    failure,
    cleared,
    running,
    playable,
    waiting,
    elapsedSeconds,
    remaining,
    open,
    queue,
    target,
    targetHidden,
    stuck,
    started,
    canUndo,
    canRedo,
    seedCode,
    start,
    pause,
    restore,
    begin,
    startNew,
    startTrial,
    undo,
    redo,
    restart,
    reveal,
    requestHint,
    closeHint,
  };
}
