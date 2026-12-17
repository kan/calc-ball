/**
 * What the next puzzle is made as: the difficulty, possibly "random". Chosen
 * per device, apart from the board in play.
 */
import { DIFFICULTIES, type Difficulty, isDifficulty } from "./model";
import { type RandomSource, randomInt } from "./random";
import { type KeyValueStorage, isRecord, readJson, writeJson } from "./storage";

export const CHOICE_KEY = "calc-ball.choice.v1";

export type DifficultyChoice = Difficulty | "random";

export const DEFAULT_CHOICE: DifficultyChoice = "easy";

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

function parseChoice(value: unknown): DifficultyChoice | undefined {
  if (!isRecord(value)) return undefined;
  const { difficulty } = value;
  return difficulty === "random" || isDifficulty(difficulty)
    ? difficulty
    : undefined;
}

/** Undefined when nothing (or nothing valid) is saved. */
export function loadChoice(
  storage: KeyValueStorage,
): DifficultyChoice | undefined {
  return readJson(storage, CHOICE_KEY, parseChoice);
}

export function saveChoice(
  storage: KeyValueStorage,
  difficulty: DifficultyChoice,
): boolean {
  return writeJson(storage, CHOICE_KEY, { difficulty });
}
