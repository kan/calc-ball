import { type Puzzle, hasValidBubbles, isValidRefill } from "./model";
import { fullPool } from "./rules";
import { clearableTargets, isBoardClearable } from "./solver";

type Identified = Pick<
  Puzzle,
  "generatorVersion" | "target" | "numbers" | "operators" | "refill"
>;

/**
 * The canonical form the puzzle ID hashes (docs/DATA_CONTRACT.md
 * 「問題の同一性と再現」). The seed and the difficulty are left out on
 * purpose, and the mode is not the puzzle's.
 */
export function canonicalPuzzleDefinition(puzzle: Identified): string {
  return JSON.stringify([
    "p1",
    puzzle.generatorVersion,
    puzzle.target,
    puzzle.numbers,
    puzzle.operators,
    // Added only where there is one: the IDs of the other boards stay.
    ...(puzzle.refill ? [puzzle.refill.capacity, puzzle.refill.order] : []),
  ]);
}

/**
 * Whether the values make a fair board: in range, and cleared with its
 * target, in the order its bubbles come out, and with no other target.
 * Nothing about how it was made is trusted.
 */
export function isFairBoard(value: {
  readonly target?: unknown;
  readonly numbers?: unknown;
  readonly operators?: unknown;
  readonly refill?: unknown;
}): value is Pick<Puzzle, "target" | "numbers" | "operators" | "refill"> {
  const { refill } = value;
  if (!hasValidBubbles(value)) return false;
  const targets = clearableTargets(fullPool(value));
  if (targets.length !== 1 || targets[0] !== value.target) return false;
  return (
    refill === undefined ||
    (isValidRefill(value, refill) &&
      isBoardClearable({ ...value, refill }, [], value.target))
  );
}

/** `p1:<SHA-256 hex>`. Refuses a board that is not fair. */
export async function puzzleId(puzzle: Identified): Promise<string> {
  if (!isFairBoard(puzzle)) {
    throw new Error("Cannot identify a board without exactly one target.");
  }
  const input = new TextEncoder().encode(canonicalPuzzleDefinition(puzzle));
  const hash = await crypto.subtle.digest("SHA-256", input);
  const hex = [...new Uint8Array(hash)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
  return `p1:${hex}`;
}
