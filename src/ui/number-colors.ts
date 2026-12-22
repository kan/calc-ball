/**
 * The colours of the number bubbles (DESIGN.md 9.1). As in TAKO-SEN, they are
 * given out board by board, so that the numbers on one board differ as much
 * as they can; the number itself is always told by its text.
 */

export interface BallColor {
  readonly background: string;
  /** For the dark ones, on which the usual ink cannot be read. */
  readonly foreground?: string;
}

/**
 * No oranges or browns: those are the operators'. Neighbours here go to
 * neighbouring values, so they are kept far apart.
 */
export const BALL_PALETTE: readonly BallColor[] = [
  { background: "#8fd9f7" },
  { background: "#f792bd" },
  { background: "#f7e65c" },
  { background: "#2f7d5b", foreground: "#ffffff" },
  { background: "#c9b3fa" },
  { background: "#86e09b" },
  { background: "#b8325f", foreground: "#ffffff" },
  { background: "#f2f4f3" },
  { background: "#3a62b5", foreground: "#ffffff" },
  { background: "#a9c934" },
  { background: "#565d67", foreground: "#ffffff" },
  { background: "#fbcfe0" },
  { background: "#4cc9b4" },
  { background: "#7a4bab", foreground: "#ffffff" },
  { background: "#aab4bd" },
  { background: "#7ea6f2" },
];

/**
 * A colour for each number of a board: the same number always the same one,
 * different numbers different ones until the palette runs out. Give it the
 * whole board, not what remains, so that no bubble changes colour in play.
 */
export function numberColors(
  numbers: readonly number[],
): ReadonlyMap<number, BallColor> {
  const values = [...new Set(numbers)].sort((a, b) => a - b);
  return new Map(
    values.map((value, i) => [value, BALL_PALETTE[i % BALL_PALETTE.length]]),
  );
}

/**
 * The style of each number bubble of a board, by id. An operator, whose id
 * is past them, has none: it has a colour of its own.
 */
export function bubbleStyles(
  numbers: readonly number[],
): readonly (Record<string, string> | undefined)[] {
  const colors = numberColors(numbers);
  return numbers.map((number) => ballStyle(colors.get(number)!));
}

/** The CSS variables `.face` and the confetti are painted with. */
export function ballStyle({
  background,
  foreground,
}: BallColor): Record<string, string> {
  return {
    "--ball": background,
    ...(foreground ? { "--ball-ink": foreground, "--ball-shine": "25%" } : {}),
  };
}
