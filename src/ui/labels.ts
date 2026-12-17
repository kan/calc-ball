import { type DifficultyChoice } from "../core/choice";
import {
  type BubbleId,
  type BubbleSet,
  type Difficulty,
  type Mode,
  type Operator,
  isNumberBubble,
  operatorOf,
} from "../core/model";
import { type MotionLevel } from "../core/settings";

/** The names players see. */
export const DIFFICULTY_LABELS: Readonly<Record<Difficulty, string>> = {
  easy: "初級",
  normal: "中級",
  hard: "上級",
};

export const DIFFICULTY_CHOICE_LABELS: Readonly<
  Record<DifficultyChoice, string>
> = { ...DIFFICULTY_LABELS, random: "ランダム" };

export const MODE_LABELS: Readonly<Record<Mode, string>> = {
  normal: "ふつう",
  provisional: "仮の答え",
};

export const MODE_NOTES: Readonly<Record<Mode, string>> = {
  normal: "目標の数を見ながら消していく",
  provisional: "目標を伏せて始め、本当の答えを推理する",
};

export const MOTION_LABELS: Readonly<Record<MotionLevel, string>> = {
  0: "止める",
  1: "ゆっくり",
  1.5: "ふつう",
  2.5: "はやい",
  4: "げきはや",
};

/** Read aloud: the signs alone are skipped or misread by screen readers. */
export const OPERATOR_NAMES: Readonly<Record<Operator, string>> = {
  "+": "たす",
  "−": "ひく",
  "×": "かける",
  "÷": "わる",
};

/** What a bubble shows. */
export function bubbleText(bubbles: BubbleSet, id: BubbleId): string {
  return isNumberBubble(bubbles, id)
    ? String(bubbles.numbers[id])
    : operatorOf(bubbles, id);
}

/** What a bubble is called for a screen reader. */
export function bubbleName(bubbles: BubbleSet, id: BubbleId): string {
  return isNumberBubble(bubbles, id)
    ? String(bubbles.numbers[id])
    : OPERATOR_NAMES[operatorOf(bubbles, id)];
}

/** The colour band of a number (DESIGN.md 9.1): 1–5, 6–15, 16–30, 31–60. */
export function numberBand(value: number): 1 | 2 | 3 | 4 {
  if (value <= 5) return 1;
  if (value <= 15) return 2;
  return value <= 30 ? 3 : 4;
}
