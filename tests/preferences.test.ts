import { describe, expect, it } from "vitest";
import {
  CHOICE_KEY,
  loadChoice,
  pickDifficulty,
  saveChoice,
} from "../src/core/choice";
import { createWideSeededRandom } from "../src/core/random";
import {
  SETTINGS_KEY,
  defaultSettings,
  loadSettings,
  saveSettings,
} from "../src/core/settings";
import { MemoryStorage } from "./helpers";

describe("settings", () => {
  it("starts still on a device that asks for less motion", () => {
    expect(defaultSettings(true).motion).toBe(0);
    expect(defaultSettings(false).motion).toBe(1.5);
  });

  it("comes back as saved", () => {
    const storage = new MemoryStorage();
    expect(loadSettings(storage)).toBeUndefined();
    const settings = { motion: 4, sound: true, haptics: false } as const;
    saveSettings(storage, settings);
    expect(loadSettings(storage)).toEqual(settings);
  });

  it("refuses a speed there is not", () => {
    const storage = new MemoryStorage();
    storage.setItem(
      SETTINGS_KEY,
      JSON.stringify({ motion: 3, sound: false, haptics: true }),
    );
    expect(loadSettings(storage)).toBeUndefined();
    expect(storage.getItem(`${SETTINGS_KEY}.corrupt`)).not.toBeNull();
  });
});

describe("the choice for new puzzles", () => {
  it("comes back as saved, random included", () => {
    const storage = new MemoryStorage();
    expect(loadChoice(storage)).toBeUndefined();
    const choice = { difficulty: "random", mode: "provisional" } as const;
    saveChoice(storage, choice);
    expect(loadChoice(storage)).toEqual(choice);
    storage.setItem(CHOICE_KEY, '{"difficulty":"easy"}');
    expect(loadChoice(storage)).toBeUndefined();
  });

  it("draws every difficulty for random, and only the chosen one else", () => {
    const random = createWideSeededRandom("choice");
    const drawn = Array.from({ length: 60 }, () =>
      pickDifficulty("random", random),
    );
    expect(new Set(drawn)).toEqual(new Set(["easy", "normal", "hard"]));
    expect(pickDifficulty("hard", random)).toBe("hard");
  });
});
