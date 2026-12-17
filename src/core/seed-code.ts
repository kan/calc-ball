import { isSupportedGeneratorVersion } from "./generator";
import { type Difficulty, isDifficulty } from "./model";

/**
 * The seed code shown to players: `CALC:<version>:<difficulty>:<seed>`
 * (DATA_CONTRACT.md). It is the input that regenerates a board, not the
 * puzzle's identity.
 */
export interface SeedCode {
  readonly version: string;
  readonly difficulty: Difficulty;
  readonly seed: string;
}

const PREFIX = "CALC";
/** In UTF-16 code units. */
export const MAX_SEED_LENGTH = 128;

/**
 * Whether the seed can be URI-encoded: a lone surrogate (half of an emoji
 * cut off) cannot. Asked of the encoder itself, as a pattern for it needs a
 * lookbehind, which iOS Safari before 16.4 refuses to parse.
 */
function isEncodable(seed: string): boolean {
  try {
    encodeURIComponent(seed);
    return true;
  } catch {
    return false;
  }
}

export function isValidSeed(seed: string): boolean {
  return (
    seed.length >= 1 && seed.length <= MAX_SEED_LENGTH && isEncodable(seed)
  );
}

export function encodeSeedCode(code: SeedCode): string {
  return `${PREFIX}:${code.version}:${code.difficulty}:${encodeURIComponent(code.seed)}`;
}

/**
 * Reads the code of a saved record, which repeats the version and the
 * difficulty beside it: undefined unless they agree.
 */
export function parseSavedSeedCode(saved: {
  readonly seedCode?: unknown;
  readonly generatorVersion?: unknown;
  readonly difficulty?: unknown;
}): SeedCode | undefined {
  if (typeof saved.seedCode !== "string") return undefined;
  const code = parseSeedCode(saved.seedCode);
  return code?.version === saved.generatorVersion &&
    code?.difficulty === saved.difficulty
    ? code
    : undefined;
}

/**
 * Reads a code a player typed or pasted; surrounding spaces are ignored.
 * Only the form encodeSeedCode writes is accepted, so one board has one
 * code (no raw spaces, no needlessly escaped letters).
 */
export function parseSeedCode(text: string): SeedCode | undefined {
  const trimmed = text.trim();
  const parts = trimmed.split(":");
  if (parts.length !== 4 || parts[0] !== PREFIX) return undefined;
  const [, version, difficulty, encodedSeed] = parts;
  if (!isSupportedGeneratorVersion(version) || !isDifficulty(difficulty)) {
    return undefined;
  }
  let seed: string;
  try {
    seed = decodeURIComponent(encodedSeed);
  } catch {
    return undefined;
  }
  if (!isValidSeed(seed)) return undefined;
  const code = { version, difficulty, seed };
  return encodeSeedCode(code) === trimmed ? code : undefined;
}
