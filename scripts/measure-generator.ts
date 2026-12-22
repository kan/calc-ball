/**
 * `npm run measure [boards]`: what the boards made now are like, and how
 * long they take (DESIGN.md 14.2).
 */
import { performance } from "node:perf_hooks";
import { measureFirstMoves } from "../src/core/generator-c2";
import { generatePuzzle } from "../src/core/generator";
import {
  DIFFICULTIES,
  MAX_NUMBER,
  MAX_TARGET,
  MIN_TARGET,
  type Move,
  OPERATORS,
  type Puzzle,
  setCount,
} from "../src/core/model";
import {
  type RandomSource,
  createWideSeededRandom,
  randomInt,
} from "../src/core/random";
import { type Pool, calculate, fullPool, openMoves } from "../src/core/rules";
import { decidedMoves } from "../src/core/techniques";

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
function randomPlayClears(puzzle: Puzzle, random: RandomSource): boolean {
  const moves: Move[] = [];
  for (;;) {
    const choices = openMoves(puzzle, moves, puzzle.target);
    if (choices.length === 0) return moves.length === setCount(puzzle);
    moves.push(choices[randomInt(random, choices.length)]);
  }
}

/**
 * How many sets the techniques decide that can be taken off at once,
 * averaged along one clear.
 */
function decidedAlongClear(puzzle: Puzzle): number {
  const counts: number[] = [];
  const moves: Move[] = [];
  while (moves.length < setCount(puzzle)) {
    const decided = decidedMoves(puzzle, moves, puzzle.target);
    counts.push(decided.length);
    moves.push(decided[0]);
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
      if (randomPlayClears(puzzle, random)) cleared += 1;
    }
    clears.push(cleared / PLAYOUTS);
    const first = measureFirstMoves(puzzle, puzzle.target);
    traps.push(first.traps / first.formulas);
    decided.push(decidedMoves(puzzle, [], puzzle.target).length);
    along.push(decidedAlongClear(puzzle));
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
