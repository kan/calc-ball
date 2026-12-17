/**
 * What the next puzzle is made as: the difficulty, possibly "random", and
 * the mode. Chosen per device, apart from the board in play.
 */
import {
  DIFFICULTIES,
  type Difficulty,
  type Mode,
  isDifficulty,
  isMode,
} from "./model";
import { type RandomSource, randomInt } from "./random";
import { type KeyValueStorage, isRecord, readJson, writeJson } from "./storage";

export const CHOICE_KEY = "calc-ball.choice.v1";

export type DifficultyChoice = Difficulty | "random";

export interface PuzzleChoice {
  readonly difficulty: DifficultyChoice;
  readonly mode: Mode;
}

export const DEFAULT_CHOICE: PuzzleChoice = {
  difficulty: "easy",
  mode: "normal",
};

/**
 * The difficulty to make the next puzzle at. The board, its seed and its
 * record keep the difficulty drawn, never "random".
 */
export function pickDifficulty(
  choice: DifficultyChoice,
  random: RandomSource,
): Difficulty {
  return choice === "random"
    ? DIFFICULTIES[randomInt(random, DIFFICULTIES.length)]
    : choice;
}

function parseChoice(value: unknown): PuzzleChoice | undefined {
  if (!isRecord(value)) return undefined;
  const { difficulty, mode } = value;
  if (difficulty !== "random" && !isDifficulty(difficulty)) return undefined;
  return isMode(mode) ? { difficulty, mode } : undefined;
}

/** Undefined when nothing (or nothing valid) is saved. */
export function loadChoice(storage: KeyValueStorage): PuzzleChoice | undefined {
  return readJson(storage, CHOICE_KEY, parseChoice);
}

export function saveChoice(
  storage: KeyValueStorage,
  choice: PuzzleChoice,
): boolean {
  return writeJson(storage, CHOICE_KEY, choice);
}
