/**
 * Choosing bubbles and judging the formula (DESIGN.md chapter 5), shared by
 * the play screen and the tutorial. It holds the chosen bubbles and the
 * answer on show; what a right formula does is the caller's.
 */
import { type Ref, onScopeDispose, shallowRef } from "vue";
import { type BubbleId, type Move, type Puzzle } from "../core/model";
import { type Judgement } from "../core/play";
import {
  EMPTY_SELECTION,
  type Selection,
  select,
  selectedMove,
} from "../core/selection";
import { type FeedbackKind } from "./feedback";

/** How long a wrong answer stays in the slots. */
const MISS_MS = 900;
const NOTICE_MS = 1600;

/** A formula just judged, kept on show for a moment. */
export interface JudgedFormula extends Judgement {
  readonly move: Move;
}

export interface FormulaOptions {
  readonly puzzle: Readonly<Ref<Puzzle | undefined>>;
  judge(move: Move): Judgement;
  /** A right formula: takes the set off. */
  accept(move: Move): void;
  /** A wrong formula, where misses count. */
  miss?(): void;
  feedback(kind: FeedbackKind): void;
}

export function useFormula(options: FormulaOptions) {
  const selection = shallowRef<Selection>(EMPTY_SELECTION);
  const judged = shallowRef<JudgedFormula>();
  const notice = shallowRef("");
  let missTimer: ReturnType<typeof setTimeout> | undefined;
  let noticeTimer: ReturnType<typeof setTimeout> | undefined;

  /**
   * Back to nothing chosen. Every change of the board calls this, which also
   * stops the old board's timers from touching the new one.
   */
  function clear(): void {
    clearTimeout(missTimer);
    selection.value = EMPTY_SELECTION;
    judged.value = undefined;
  }

  function say(text: string): void {
    clearTimeout(noticeTimer);
    notice.value = text;
    noticeTimer = setTimeout(() => (notice.value = ""), NOTICE_MS);
  }

  function choose(id: BubbleId): void {
    const puzzle = options.puzzle.value;
    if (!puzzle) return;
    // The next formula may begin while the last answer is still on show.
    if (judged.value) clear();
    const result = select(puzzle, selection.value, id);
    if (result.outcome === "full") {
      say("数字は 2 つまでです。選んだ数字をもう一度押すと外せます");
      options.feedback("miss");
      return;
    }
    selection.value = result.selection;
    const move = selectedMove(puzzle, result.selection);
    if (!move) {
      options.feedback("tap");
      return;
    }
    const judgement = options.judge(move);
    if (judgement.matches) {
      clear();
      options.accept(move);
      judged.value = { move, ...judgement };
    } else {
      judged.value = { move, ...judgement };
      options.miss?.();
      if (judgement.answer === undefined) say("割り切れません");
      options.feedback("miss");
    }
    missTimer = setTimeout(clear, MISS_MS);
  }

  onScopeDispose(() => {
    clearTimeout(missTimer);
    clearTimeout(noticeTimer);
  });

  return {
    selection,
    judged,
    notice,
    choose,
    clear,
    say,
  };
}
