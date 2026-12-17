/**
 * The tutorial (DESIGN.md 15.1): a fixed board of four sets, played through
 * step by step. Nothing of it is recorded: no results, clock or hint count.
 */
import {
  type BubbleId,
  type Puzzle,
  isNumberBubble,
  operatorOf,
} from "./model";
import { type Formula } from "./rules";
import { type KeyValueStorage, readJson, writeJson } from "./storage";

export const TUTORIAL_KEY = "calc-ball.tutorial.v1";

/** 7 + 3, 13 − 3, 5 × 2 and 40 ÷ 4. Not a generated board: it has no seed. */
export const TUTORIAL_PUZZLE: Puzzle = {
  generatorVersion: "tutorial",
  difficulty: "easy",
  seed: "",
  target: 10,
  numbers: [2, 3, 3, 4, 5, 7, 13, 40],
  operators: [1, 1, 1, 1],
};

export type TutorialStep =
  /** Make this formula; only its bubbles can be chosen. */
  | {
      readonly id: "add" | "subtract" | "large" | "last";
      readonly action: "formula";
      readonly formula: Formula;
    }
  | { readonly id: "undo"; readonly action: "undo" }
  | { readonly id: "redo"; readonly action: "redo" };

export const TUTORIAL_STEPS: readonly TutorialStep[] = [
  {
    id: "add",
    action: "formula",
    formula: { large: 7, operator: "+", small: 3 },
  },
  {
    id: "subtract",
    action: "formula",
    formula: { large: 13, operator: "−", small: 3 },
  },
  { id: "undo", action: "undo" },
  { id: "redo", action: "redo" },
  {
    id: "large",
    action: "formula",
    formula: { large: 40, operator: "÷", small: 4 },
  },
  {
    id: "last",
    action: "formula",
    formula: { large: 5, operator: "×", small: 2 },
  },
];

/** Whether the step lets the player choose the bubble. */
export function canChoose(step: TutorialStep, id: BubbleId): boolean {
  if (step.action !== "formula") return false;
  const { large, operator, small } = step.formula;
  if (!isNumberBubble(TUTORIAL_PUZZLE, id)) {
    return operatorOf(TUTORIAL_PUZZLE, id) === operator;
  }
  const value = TUTORIAL_PUZZLE.numbers[id];
  return value === large || value === small;
}

/** Whether the tutorial has not been seen (or called off) on the device. */
export function shouldShowTutorial(storage: KeyValueStorage): boolean {
  return (
    readJson(storage, TUTORIAL_KEY, (value) =>
      value === true ? true : undefined,
    ) !== true
  );
}

export function rememberTutorial(storage: KeyValueStorage): boolean {
  return writeJson(storage, TUTORIAL_KEY, true);
}
