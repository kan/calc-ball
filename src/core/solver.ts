/**
 * Whether a board can be cleared, searched completely and without knowing
 * how the board was made (AGENTS.md 「Generator」).
 *
 * The largest number left must be the larger one of its set, and for a given
 * target each operator leaves it at most one partner; of the four, at most
 * two can apply at once (− ÷ above the target, + × below it). So the search
 * branches at most twice per set, and boards seen before are remembered.
 */
import { MAX_NUMBER, OPERATORS } from "./model";
import {
  type Formula,
  type Pool,
  calculate,
  partnerOfLarger,
  without,
} from "./rules";

/** The sets that clear the pool with the target, or undefined: a dead board. */
export function solve(pool: Pool, target: number): Formula[] | undefined {
  const numbers = [...pool.numbers];
  const operators = [...pool.operators];
  const path: Formula[] = [];
  const dead = new Set<string>();

  function search(from: number): boolean {
    let large = from;
    while (large > 0 && numbers[large] === 0) large -= 1;
    if (large === 0) return operators.every((count) => count === 0);
    const key = `${numbers.slice(1, large + 1).join()}|${operators.join()}`;
    if (dead.has(key)) return false;
    numbers[large] -= 1;
    for (const [index, operator] of OPERATORS.entries()) {
      if (operators[index] === 0) continue;
      const small = partnerOfLarger(large, operator, target);
      if (small === undefined || numbers[small] === 0) continue;
      numbers[small] -= 1;
      operators[index] -= 1;
      path.push({ large, operator, small });
      const cleared = search(large);
      numbers[small] += 1;
      operators[index] += 1;
      if (cleared) {
        numbers[large] += 1;
        return true;
      }
      path.pop();
    }
    numbers[large] += 1;
    dead.add(key);
    return false;
  }

  return search(MAX_NUMBER) ? path : undefined;
}

export function isClearable(pool: Pool, target: number): boolean {
  return solve(pool, target) !== undefined;
}

/**
 * Every target (a whole number from 1) the pool can be cleared with. The
 * largest number has to be in some set, so only its answers can be one.
 */
export function clearableTargets(pool: Pool): number[] {
  let large = MAX_NUMBER;
  while (large > 0 && pool.numbers[large] === 0) large -= 1;
  if (large === 0) return [];
  const candidates = new Set<number>();
  for (let small = 1; small <= large; small += 1) {
    if (pool.numbers[small] <= (small === large ? 1 : 0)) continue;
    for (const [index, operator] of OPERATORS.entries()) {
      if (pool.operators[index] === 0) continue;
      const answer = calculate(large, operator, small);
      if (answer !== undefined && answer >= 1) candidates.add(answer);
    }
  }
  return [...candidates]
    .filter((target) => isClearable(pool, target))
    .sort((a, b) => a - b);
}

/** Whether taking the formula off leaves a board that can still be cleared. */
export function keepsClearable(
  pool: Pool,
  target: number,
  formula: Formula,
): boolean {
  return isClearable(without(pool, formula), target);
}
