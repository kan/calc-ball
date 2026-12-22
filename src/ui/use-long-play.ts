/**
 * 試作: 長い問題 (issue #8), for the prototype page (src/LabApp.vue). It
 * holds one long board, its clock and its hint; the rules are in
 * src/core/lab/. Nothing is saved: a reload starts over.
 */
import { type Ref, computed, onScopeDispose, ref, shallowRef } from "vue";
import { type BubbleId, type Move, isNumberBubble } from "../core/model";
import {
  type PlayTimer,
  WAITING_TIMER,
  elapsedTimerSeconds,
  finishTimer,
  pauseTimer,
  startTimer,
} from "../core/play-timer";
import { moveAnswer } from "../core/rules";
import { type Settings } from "../core/settings";
import { type LongOptions, generateLong } from "../core/lab/long-generator";
import {
  type LongPuzzle,
  isLongCleared,
  isLongStuck,
  REFILL,
  openIds,
  queueNow,
  remainingIds,
} from "../core/lab/long-puzzle";
import { type LongHint, longHint } from "../core/lab/long-solver";
import { giveFeedback } from "./feedback";
import { randomSeed } from "./puzzle-generation";
import { useFormula } from "./use-formula";

export interface LongGame {
  readonly options: LongOptions;
  readonly long: LongPuzzle;
}

export function useLongPlay(settings: Ref<Settings>) {
  const game = shallowRef<LongGame>();
  const moves = shallowRef<readonly Move[]>([]);
  const redoStack = shallowRef<readonly Move[]>([]);
  const timer = shallowRef<PlayTimer>(WAITING_TIMER);
  const undoCount = ref(0);
  const hintsUsed = ref(0);
  const hint = shallowRef<LongHint>();
  /** Counts the boards, so the board's element starts afresh for each. */
  const round = ref(0);
  const now = ref(Date.now());
  let clock: ReturnType<typeof setInterval> | undefined;

  const puzzle = computed(() => game.value?.long.puzzle);
  const cleared = computed(
    () => !!game.value && isLongCleared(game.value.long, moves.value),
  );
  const running = computed(() => timer.value.status === "running");
  const open = computed(() =>
    game.value ? openIds(game.value.long, moves.value) : [],
  );
  const remaining = computed(() =>
    game.value ? remainingIds(game.value.long, moves.value) : [],
  );
  const queue = computed(() =>
    game.value ? queueNow(game.value.long, moves.value) : [],
  );
  /** The ones the next set brings out, shown behind the board's bubbles. */
  const coming = computed(() => queue.value.slice(0, REFILL));
  const stuck = computed(
    () => !!game.value && isLongStuck(game.value.long, moves.value),
  );
  const elapsedSeconds = computed(() =>
    elapsedTimerSeconds(timer.value, now.value),
  );
  const focus = computed<ReadonlySet<BubbleId>>(
    () => new Set(hint.value?.kind === "move" ? hint.value.move : []),
  );

  /** What the board is sized for: the bubbles that start out. */
  const counts = computed(() => {
    const long = game.value?.long;
    if (!long) return { numbers: 0, operators: 0 };
    const out = openIds(long, []);
    const numbers = out.filter((id) => isNumberBubble(long.puzzle, id)).length;
    return { numbers, operators: out.length - numbers };
  });

  const formula = useFormula({
    puzzle,
    judge: (move) => {
      const answer = moveAnswer(puzzle.value!, move);
      return { answer, matches: answer === puzzle.value!.target };
    },
    accept: (move) => advance([...moves.value, move], []),
    feedback: (kind) => giveFeedback(kind, settings.value),
  });

  function setTimer(next: PlayTimer): void {
    timer.value = next;
    now.value = Date.now();
    if (next.status === "running" && clock === undefined) {
      clock = setInterval(() => (now.value = Date.now()), 1000);
    } else if (next.status !== "running" && clock !== undefined) {
      clearInterval(clock);
      clock = undefined;
    }
  }

  onScopeDispose(() => clearInterval(clock));

  function setMoves(next: readonly Move[], redo: readonly Move[]): void {
    formula.clear();
    hint.value = undefined;
    moves.value = next;
    redoStack.value = redo;
  }

  function advance(next: readonly Move[], redo: readonly Move[]): void {
    setMoves(next, redo);
    const last = isLongCleared(game.value!.long, next);
    if (last) setTimer(finishTimer(timer.value, Date.now()));
    giveFeedback(last ? "clear" : "pop", settings.value);
  }

  /** A new board; an empty seed draws one. */
  function begin(options: LongOptions, seed = ""): void {
    const long = generateLong(seed || randomSeed(), options);
    game.value = { options, long };
    round.value += 1;
    undoCount.value = 0;
    hintsUsed.value = 0;
    setMoves([], []);
    setTimer(startTimer(WAITING_TIMER, Date.now()));
  }

  function pause(): void {
    setTimer(pauseTimer(timer.value, Date.now()));
  }

  function resume(): void {
    if (game.value && !cleared.value) {
      setTimer(startTimer(timer.value, Date.now()));
    }
  }

  function undo(count = 1): void {
    if (moves.value.length === 0) return;
    const kept = Math.max(0, moves.value.length - count);
    const back = moves.value.slice(kept).reverse();
    undoCount.value += 1;
    setMoves(moves.value.slice(0, kept), [...redoStack.value, ...back]);
  }

  function redo(): void {
    const redo = redoStack.value;
    if (redo.length === 0) return;
    advance([...moves.value, redo[redo.length - 1]], redo.slice(0, -1));
  }

  function restart(): void {
    undo(moves.value.length);
  }

  function requestHint(): void {
    if (!game.value || cleared.value) return;
    hintsUsed.value += 1;
    hint.value = longHint(game.value.long, moves.value);
  }

  function closeHint(): void {
    hint.value = undefined;
  }

  return {
    game,
    puzzle,
    moves,
    redoStack,
    undoCount,
    hintsUsed,
    hint,
    round,
    cleared,
    running,
    open,
    remaining,
    queue,
    coming,
    stuck,
    elapsedSeconds,
    focus,
    counts,
    formula,
    begin,
    pause,
    resume,
    undo,
    redo,
    restart,
    requestHint,
    closeHint,
  };
}
