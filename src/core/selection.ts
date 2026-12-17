/**
 * The bubbles chosen for the next formula (DESIGN.md chapter 5). The screen
 * asks to choose a bubble by id; how it was found (a tap, a key, a button)
 * does not matter here, so the operators can move out of the board later.
 */
import {
  type BubbleId,
  type BubbleSet,
  type Move,
  isNumberBubble,
} from "./model";
import { largerFirst, toMove } from "./rules";

export interface Selection {
  /** At most two, in the order chosen. */
  readonly numbers: readonly BubbleId[];
  readonly operator?: BubbleId;
}

export const EMPTY_SELECTION: Selection = { numbers: [] };

export type SelectOutcome =
  | "added"
  | "removed"
  /** Another operator took the chosen one's place. */
  | "replaced"
  /** A third number: refused. */
  | "full";

export function isSelected(selection: Selection, id: BubbleId): boolean {
  return selection.operator === id || selection.numbers.includes(id);
}

/** Chooses a bubble, or lets go of it if it was chosen. */
export function select(
  bubbles: BubbleSet,
  selection: Selection,
  id: BubbleId,
): { readonly selection: Selection; readonly outcome: SelectOutcome } {
  const { numbers, operator } = selection;
  if (isNumberBubble(bubbles, id)) {
    if (numbers.includes(id)) {
      const rest = numbers.filter((n) => n !== id);
      return { selection: { ...selection, numbers: rest }, outcome: "removed" };
    }
    if (numbers.length >= 2) return { selection, outcome: "full" };
    return {
      selection: { ...selection, numbers: [...numbers, id] },
      outcome: "added",
    };
  }
  if (operator === id) return { selection: { numbers }, outcome: "removed" };
  return {
    selection: { numbers, operator: id },
    outcome: operator === undefined ? "added" : "replaced",
  };
}

/** The formula, once all three are chosen. */
export function selectedMove(
  bubbles: BubbleSet,
  { numbers, operator }: Selection,
): Move | undefined {
  return numbers.length === 2 && operator !== undefined
    ? toMove(bubbles, numbers[0], operator, numbers[1])
    : undefined;
}

/**
 * The chosen bubbles as the formula reads: number, operator, number, with
 * the larger number first once both are there, as it is calculated.
 */
export function formulaSlots(
  bubbles: BubbleSet,
  { numbers: [a, b], operator }: Selection,
): readonly [left?: BubbleId, operator?: BubbleId, right?: BubbleId] {
  if (a === undefined || b === undefined) return [a, operator, undefined];
  const [left, right] = largerFirst(bubbles, a, b);
  return [left, operator, right];
}
