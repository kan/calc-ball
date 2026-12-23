import { type DifficultyChoice } from "../core/choice";
import { boardShapeOf, currentGeneratorVersion } from "../core/generator";
import {
  type BubbleId,
  type BubbleSet,
  type Difficulty,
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

function sizeOf(difficulty: Difficulty): string {
  const version = currentGeneratorVersion(difficulty);
  const { sets, capacity } = boardShapeOf(version, difficulty);
  const total = `${sets * 3} 個`;
  return capacity ? `${total}（盤面に最大 ${capacity} 個）` : total;
}

export const DIFFICULTY_CHOICE_NOTES: Readonly<
  Record<DifficultyChoice, string>
> = {
  easy: `${sizeOf("easy")}。相手が 1 つの数から消すと、消しきりやすい`,
  normal: `${sizeOf("normal")}。消す順番を読む`,
  hard: `${sizeOf("hard")}。大きい数どうしの引き算も使う`,
  random: "3 つの中から、問題ごとに選ばれる",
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
