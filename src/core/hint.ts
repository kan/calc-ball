/**
 * Hints (DESIGN.md chapter 11): they show where to look, never a formula
 * that would leave a dead board. The words are the screen's
 * (src/ui/hint-view.ts).
 */
import { type Clue, boardShapeOf } from "./generator";
import {
  type BubbleId,
  type Move,
  type Puzzle,
  type TargetRange,
  isNumberBubble,
  operatorOf,
} from "./model";
import {
  type PlayBoard,
  aimedTarget,
  isCleared,
  open,
  remaining,
  takeOff,
  undo,
} from "./play";
import { type Formula, bubblesFor, formulaOf, poolOf } from "./rules";
import { isBoardClearable, solveBoard } from "./solver";
import { type TechniqueStep, findTechniques } from "./techniques";

export type HintStage = 1 | 2 | 3;

export type Hint =
  /** A technique decides a set. */
  | {
      readonly kind: "technique";
      readonly technique: TechniqueStep;
      readonly formula: Formula;
      readonly move: Move;
      /** Bubbles still wait, and were counted: the reason has to say so. */
      readonly queued: boolean;
    }
  /**
   * No technique decides a set that can be taken off now: the next set of a
   * full clear the solver found.
   */
  | {
      readonly kind: "solver";
      readonly formula: Formula;
      readonly move: Move;
      readonly queued: boolean;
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
   * Before the first set with the target hidden: how to work the target
   * out (DESIGN.md 13.2). It never names the answer, so it has no stage 3.
   */
  | {
      readonly kind: "deduce";
      /** What tells the most on boards made as this one. */
      readonly clue: Clue;
      /** The operator it is about, and how many there are, waiting or not. */
      readonly operator: "+" | "÷";
      readonly count: number;
      /** Those of them on the board. */
      readonly operators: readonly BubbleId[];
      /**
       * Of the numbers to look at, those on the board: the largest, one for
       * each ÷, or all that could be the multiple or a part of some target.
       */
      readonly numbers: readonly BubbleId[];
      /** How many there are to look at, the waiting ones too. */
      readonly numberCount: number;
      readonly targets: TargetRange;
      readonly queued: boolean;
    };

/** Undefined on a cleared board. */
export function findHint(puzzle: Puzzle, board: PlayBoard): Hint | undefined {
  if (isCleared(puzzle, board)) return undefined;
  const ids = remaining(puzzle, board);
  const target = aimedTarget(puzzle, board);
  const onBoard = open(puzzle, board);
  const queued = onBoard.length < ids.length;
  if (target === undefined) return deduceHint(puzzle, ids, onBoard);

  const solution = solveBoard(puzzle, board.moves, target);
  if (!solution) return deadHint(puzzle, board, target);

  // The queue counts in what is decided, but only a set wholly on the board
  // can be shown (DESIGN.md 11.1).
  for (const technique of findTechniques(poolOf(puzzle, ids), target)) {
    const { formula } = technique;
    const move = bubblesFor(puzzle, onBoard, formula);
    // A decided set always fits the values; that the ones coming out still
    // come in time is asked of the solver.
    if (move && isBoardClearable(puzzle, [...board.moves, move], target)) {
      return { kind: "technique", technique, formula, move, queued };
    }
  }
  const [move] = solution;
  return { kind: "solver", formula: formulaOf(puzzle, move), move, queued };
}

/** How to work out a hidden target (DESIGN.md 11.3 and 13.2). */
function deduceHint(
  puzzle: Puzzle,
  ids: readonly BubbleId[],
  onBoard: readonly BubbleId[],
): Hint {
  const isOut = (id: BubbleId) => onBoard.includes(id);
  const { clue, targets } = boardShapeOf(
    puzzle.generatorVersion,
    puzzle.difficulty,
  );
  if (!clue) throw new Error("The target of this board is not hidden.");
  const operator = clue === "sums" ? "+" : "÷";
  const operators = ids.filter(
    (id) => !isNumberBubble(puzzle, id) && operatorOf(puzzle, id) === operator,
  );
  const all = ids.filter((id) => isNumberBubble(puzzle, id));
  const lookAt: Record<Clue, () => readonly BubbleId[]> = {
    sums: () => all.filter((id) => puzzle.numbers[id] < targets.max),
    multiples: () => all.filter((id) => puzzle.numbers[id] >= targets.min * 2),
    // Of equal numbers, those on the board first: they can be shown.
    largest: () =>
      all
        .sort(
          (a, b) =>
            puzzle.numbers[b] - puzzle.numbers[a] ||
            Number(isOut(b)) - Number(isOut(a)),
        )
        .slice(0, operators.length),
  };
  const numbers = lookAt[clue]();
  return {
    kind: "deduce",
    clue,
    operator,
    count: operators.length,
    operators: operators.filter(isOut),
    numbers: numbers.filter(isOut),
    numberCount: numbers.length,
    targets,
    queued: onBoard.length < ids.length,
  };
}

function deadHint(puzzle: Puzzle, board: PlayBoard, target: number): Hint {
  for (let count = 1; count < board.moves.length; count += 1) {
    if (isBoardClearable(puzzle, undo(board, count).moves, target)) {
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
      return stage > 1 ? hint.numbers : hint.operators;
    case "dead":
      return [];
  }
}
