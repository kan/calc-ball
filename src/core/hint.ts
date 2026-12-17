/**
 * Hints (DESIGN.md chapter 11): they show where to look, never a formula
 * that would leave a dead board. The words are the screen's
 * (src/ui/hint-view.ts).
 */
import {
  type BubbleId,
  type Move,
  type Puzzle,
  isNumberBubble,
  operatorOf,
} from "./model";
import {
  type PlayBoard,
  aimedTarget,
  isCleared,
  remaining,
  remainingPool,
  takeOff,
  undo,
} from "./play";
import { type Formula, bubblesFor, poolOf } from "./rules";
import { isClearable, solve } from "./solver";
import { type TechniqueStep, findTechniques } from "./techniques";

export type HintStage = 1 | 2 | 3;

export type Hint =
  /** A technique decides a set. */
  | {
      readonly kind: "technique";
      readonly technique: TechniqueStep;
      readonly formula: Formula;
      readonly move: Move;
    }
  /** No technique applies: a set of a full clear the solver found. */
  | {
      readonly kind: "solver";
      readonly formula: Formula;
      readonly move: Move;
    }
  /** A dead board: go back this many sets (DESIGN.md 11.2). */
  | {
      readonly kind: "dead";
      readonly undoCount: number;
      /**
       * Going back any shorter way does not help while aiming at the
       * provisional target: the target itself is wrong.
       */
      readonly wrongTarget: boolean;
    }
  /**
   * Before the first set of the provisional mode: how to work the target
   * out (DESIGN.md 13.2). It never names the answer, so it has no stage 3.
   */
  | {
      readonly kind: "deduce";
      readonly divisions: readonly BubbleId[];
      /** As many of the largest numbers as there are divisions. */
      readonly largest: readonly BubbleId[];
    };

/** Undefined on a cleared board. */
export function findHint(puzzle: Puzzle, board: PlayBoard): Hint | undefined {
  if (isCleared(puzzle, board)) return undefined;
  const ids = remaining(puzzle, board);
  const target = aimedTarget(puzzle, board);
  if (target === undefined) {
    const divisions = ids.filter(
      (id) => !isNumberBubble(puzzle, id) && operatorOf(puzzle, id) === "÷",
    );
    const numbers = ids.filter((id) => isNumberBubble(puzzle, id));
    // Ids ascend with the numbers, so the largest are the last.
    const largest =
      divisions.length > 0 ? numbers.slice(-divisions.length) : [];
    return { kind: "deduce", divisions, largest };
  }

  const pool = poolOf(puzzle, ids);
  const solution = solve(pool, target);
  if (!solution) return deadHint(puzzle, board, target);

  const [technique] = findTechniques(pool, target);
  const formula = technique?.formula ?? solution[0];
  const move = bubblesFor(puzzle, ids, formula)!;
  return technique
    ? { kind: "technique", technique, formula, move }
    : { kind: "solver", formula, move };
}

function deadHint(puzzle: Puzzle, board: PlayBoard, target: number): Hint {
  for (let count = 1; count < board.moves.length; count += 1) {
    if (isClearable(remainingPool(puzzle, undo(board, count)), target)) {
      return { kind: "dead", undoCount: count, wrongTarget: false };
    }
  }
  return {
    kind: "dead",
    undoCount: board.moves.length,
    // The start can always be cleared, with the true target.
    wrongTarget: target !== puzzle.target,
  };
}

export function lastStage(hint: Hint): HintStage {
  return hint.kind === "deduce" ? 2 : 3;
}

/**
 * The board after stage 3, which does what the hint said; undefined for a
 * hint without one. A wrong target goes back all the sets, and so drops it.
 */
export function applyHint(board: PlayBoard, hint: Hint): PlayBoard | undefined {
  switch (hint.kind) {
    case "technique":
    case "solver":
      return takeOff(board, hint.move);
    case "dead":
      return undo(board, hint.undoCount);
    case "deduce":
      return undefined;
  }
}

/** The bubbles a stage lights up. */
export function hintFocus(
  puzzle: Puzzle,
  hint: Hint,
  stage: HintStage,
): readonly BubbleId[] {
  switch (hint.kind) {
    case "technique": {
      if (stage > 1) return hint.move;
      const { technique, move } = hint;
      if (technique.id === "ONLY_OPERATOR") return [move[1]];
      return [puzzle.numbers[move[0]] === technique.number ? move[0] : move[2]];
    }
    case "solver":
      return stage > 1 ? hint.move : [hint.move[0]];
    case "deduce":
      return stage > 1 ? hint.largest : hint.divisions;
    case "dead":
      return [];
  }
}
