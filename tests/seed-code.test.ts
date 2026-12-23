import { describe, expect, it } from "vitest";
import {
  encodeSeedCode,
  isValidSeed,
  parseSeedCode,
} from "../src/core/seed-code";

describe("seed code (DATA_CONTRACT.md)", () => {
  it("writes CALC:<version>:<difficulty>:<seed> and reads it back", () => {
    const code = { version: "c1", difficulty: "hard", seed: "abc" } as const;
    expect(encodeSeedCode(code)).toBe("CALC:c1:hard:abc");
    expect(parseSeedCode("CALC:c1:hard:abc")).toEqual(code);
  });

  it("URI-encodes the seed", () => {
    const code = {
      version: "c1",
      difficulty: "easy",
      seed: "計算:🫧 x",
    } as const;
    const text = encodeSeedCode(code);
    expect(text.split(":")).toHaveLength(4);
    expect(parseSeedCode(text)).toEqual(code);
  });

  it("ignores spaces around a pasted code", () => {
    expect(parseSeedCode("  CALC:c1:normal:x \n")?.seed).toBe("x");
  });

  it.each([
    "NYORO:c1:easy:x",
    "CALC:c9:easy:x",
    "CALC:c1:expert:x",
    // c2 does not make 上級, nor c3 中級; c4 makes 上級 only.
    "CALC:c2:hard:x",
    "CALC:c3:normal:x",
    "CALC:c4:easy:x",
    "CALC:c1:easy:",
    "CALC:c1:easy:%E0",
    "CALC:c1:easy:x:y",
    "CALC:c1:easy:a b",
    "CALC:c1:easy:%61%20b",
    `CALC:c1:easy:${"x".repeat(129)}`,
  ])("rejects %j", (text) => {
    expect(parseSeedCode(text)).toBeUndefined();
  });

  it("refuses a seed with half an emoji, which cannot be encoded", () => {
    expect(isValidSeed("a\uD800")).toBe(false);
    expect(isValidSeed("\uDC00a")).toBe(false);
    expect(isValidSeed("a🫧")).toBe(true);
    expect(parseSeedCode("CALC:c1:easy:a%ED%A0%80")).toBeUndefined();
  });

  it("accepts a seed of 128 UTF-16 code units", () => {
    expect(parseSeedCode(`CALC:c1:easy:${"x".repeat(128)}`)).toBeDefined();
  });
});
