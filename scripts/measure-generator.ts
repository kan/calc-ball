/**
 * `npm run measure [boards]`: what the current generator's boards are like
 * and how long they take (DESIGN.md 14.2).
 */
import { performance } from "node:perf_hooks";
import { measureOpening } from "../src/core/generator-c1";
import { generatePuzzle } from "../src/core/generator";
import {
  DIFFICULTIES,
  MAX_NUMBER,
  MAX_TARGET,
  MIN_TARGET,
  OPERATORS,
} from "../src/core/model";
import {
  type RandomSource,
  createWideSeededRandom,
  randomInt,
} from "../src/core/random";
import {
  type Pool,
  calculate,
  formulasFor,
  fullPool,
  without,
} from "../src/core/rules";
import { decidedFormulas } from "../src/core/techniques";

const boards = Number(process.argv[2] ?? 400);
const PLAYOUTS = 60;

function mean(values: readonly number[]): number {
  return values.reduce((sum, n) => sum + n, 0) / values.length;
}

function quantile(values: readonly number[], p: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))];
}

/** Takes formulas off at random; whether everything went. */
function randomPlayClears(
  start: Pool,
  target: number,
  random: RandomSource,
): boolean {
  let pool = start;
  for (;;) {
    const formulas = formulasFor(pool, target);
    if (formulas.length === 0) return pool.numbers.every((n) => n === 0);
    pool = without(pool, formulas[randomInt(random, formulas.length)]);
  }
}

/** How many sets the techniques decide, averaged along one clear. */
function decidedAlongClear(start: Pool, target: number): number {
  const counts: number[] = [];
  let pool = start;
  while (pool.numbers.some((n) => n > 0)) {
    const decided = decidedFormulas(pool, target);
    counts.push(decided.length);
    pool = without(pool, decided[0]);
  }
  return mean(counts);
}

/**
 * DESIGN.md 13.2: the answer guessed from the largest numbers alone, one for
 * each ÷, taking the target that the most of them are 2 to 4 times of.
 */
function guessesTarget(pool: Pool, target: number): boolean {
  const divisions = pool.operators[OPERATORS.indexOf("÷")];
  const largest: number[] = [];
  for (let n = MAX_NUMBER; n >= 1 && largest.length < divisions; n -= 1) {
    for (let i = 0; i < pool.numbers[n]; i += 1) largest.push(n);
  }
  largest.length = Math.min(largest.length, divisions);
  let best: number[] = [];
  let most = 0;
  for (let guess = MIN_TARGET; guess <= MAX_TARGET; guess += 1) {
    const fits = largest.filter((n) =>
      [2, 3, 4].some((small) => calculate(n, "÷", small) === guess),
    ).length;
    if (fits > most) {
      best = [guess];
      most = fits;
    } else if (fits === most) best.push(guess);
  }
  return best.length === 1 && best[0] === target;
}

for (const difficulty of DIFFICULTIES) {
  const random = createWideSeededRandom(`measure:${difficulty}`);
  const times: number[] = [];
  const clears: number[] = [];
  const traps: number[] = [];
  const decided: number[] = [];
  const along: number[] = [];
  let guessed = 0;
  // The first boards warm the code up and are not timed.
  for (let i = -20; i < boards; i += 1) {
    const before = performance.now();
    const puzzle = generatePuzzle(`measure-${i}`, difficulty);
    const time = performance.now() - before;
    if (i < 0) continue;
    times.push(time);
    const pool = fullPool(puzzle);
    let cleared = 0;
    for (let n = 0; n < PLAYOUTS; n += 1) {
      if (randomPlayClears(pool, puzzle.target, random)) cleared += 1;
    }
    clears.push(cleared / PLAYOUTS);
    const opening = measureOpening(pool, puzzle.target);
    traps.push(opening.traps / opening.formulas);
    decided.push(opening.decided);
    along.push(decidedAlongClear(pool, puzzle.target));
    if (guessesTarget(pool, puzzle.target)) guessed += 1;
  }
  const percent = (value: number) => `${(value * 100).toFixed(0)}%`;
  console.log(`${difficulty} (${boards} boards)`);
  console.log(
    `  time: median ${quantile(times, 0.5).toFixed(1)} ms, p95 ${quantile(times, 0.95).toFixed(1)} ms, max ${Math.max(...times).toFixed(1)} ms`,
  );
  console.log(
    `  random play clears: p10 ${percent(quantile(clears, 0.1))}, median ${percent(quantile(clears, 0.5))}, p90 ${percent(quantile(clears, 0.9))}`,
  );
  console.log(
    `  first moves that spoil the clear: mean ${percent(mean(traps))}`,
  );
  console.log(
    `  sets decided by techniques: at the start median ${quantile(decided, 0.5)}, along a clear mean ${mean(along).toFixed(1)}`,
  );
  console.log(
    `  target guessed from the large numbers: ${percent(guessed / boards)}`,
  );
}
