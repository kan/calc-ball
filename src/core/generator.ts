import { C1, C1_SET_COUNTS, generateC1 } from "./generator-c1";
import { type Difficulty, type Puzzle } from "./model";

/** The version new puzzles are made with. */
export const CURRENT_GENERATOR_VERSION = C1;

interface VersionedGenerator {
  generate(seed: string, difficulty: Difficulty): Puzzle;
  readonly setCounts: Readonly<Record<Difficulty, number>>;
}

/** Every released version stays here, frozen (DESIGN.md chapter 14). */
const GENERATORS: Readonly<Record<string, VersionedGenerator>> = {
  [C1]: { generate: generateC1, setCounts: C1_SET_COUNTS },
};

export function isSupportedGeneratorVersion(version: string): boolean {
  return Object.prototype.hasOwnProperty.call(GENERATORS, version);
}

function generatorOf(version: string): VersionedGenerator {
  if (!isSupportedGeneratorVersion(version)) {
    throw new Error(`Unknown generator version: ${version}`);
  }
  return GENERATORS[version];
}

export function generatePuzzle(
  seed: string,
  difficulty: Difficulty,
  version: string = CURRENT_GENERATOR_VERSION,
): Puzzle {
  return generatorOf(version).generate(seed, difficulty);
}

/** How many sets the version's boards have at the difficulty. */
export function setCountOf(version: string, difficulty: Difficulty): number {
  return generatorOf(version).setCounts[difficulty];
}
