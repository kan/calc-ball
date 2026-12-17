import { describe, expect, it } from "vitest";
import { BALL_PALETTE, numberColors } from "../src/ui/number-colors";

const INK = "#1b2a3a";
const OPERATOR = "#ffb066";

function linear(hex: string): [number, number, number] {
  const channel = (at: number) => {
    const c = parseInt(hex.slice(at, at + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return [channel(1), channel(3), channel(5)];
}

function contrast(a: string, b: string): number {
  const [low, high] = [a, b]
    .map(linear)
    .map(([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b)
    .sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
}

function oklab(hex: string): [number, number, number] {
  const [r, g, b] = linear(hex);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

const distance = (a: string, b: string) => {
  const [x, y] = [oklab(a), oklab(b)];
  return Math.hypot(...x.map((value, i) => value - y[i]));
};

describe("BALL_PALETTE", () => {
  it("can be read on", () => {
    for (const { background, foreground = INK } of BALL_PALETTE) {
      expect(contrast(background, foreground), background).toBeGreaterThan(4.5);
    }
  });

  it("has no two colours alike, nor one like the operators'", () => {
    const colors = [...BALL_PALETTE.map((c) => c.background), OPERATOR];
    const close = colors.flatMap((a, i) =>
      colors
        .slice(i + 1)
        .filter((b) => distance(a, b) < 0.08)
        .map((b) => `${a} ${b} ${distance(a, b).toFixed(3)}`),
    );
    expect(close).toEqual([]);
  });
});

describe("numberColors", () => {
  it("gives the same number one colour and different numbers different ones", () => {
    const numbers = [7, 3, 7, 60, 12, 3, 1, 25];
    const colors = numberColors(numbers);
    expect([...colors.keys()]).toEqual([1, 3, 7, 12, 25, 60]);
    expect(new Set(colors.values()).size).toBe(6);
  });

  it("uses no colour three times on the largest board", () => {
    const numbers = Array.from({ length: 24 }, (_, i) => i * 2 + 1);
    const used = [...numberColors(numbers).values()];
    expect(new Set(used).size).toBe(BALL_PALETTE.length);
    for (const color of BALL_PALETTE) {
      expect(used.filter((c) => c === color).length).toBeLessThanOrEqual(2);
    }
  });
});
