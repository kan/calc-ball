import { type KeyValueStorage, isRecord, readJson, writeJson } from "./storage";

export const SETTINGS_KEY = "calc-ball.settings.v1";

/** How fast the bubbles drift; 0 keeps them still (DESIGN.md chapter 8). */
export const MOTION_LEVELS = [0, 1, 1.5, 2.5, 4] as const;
export type MotionLevel = (typeof MOTION_LEVELS)[number];

export interface Settings {
  readonly motion: MotionLevel;
  /** Sound effects start off, as in the sister games. */
  readonly sound: boolean;
  readonly haptics: boolean;
}

/** A device set to reduce motion starts with the bubbles still. */
export function defaultSettings(reducedMotion: boolean): Settings {
  return { motion: reducedMotion ? 0 : 1.5, sound: false, haptics: true };
}

function parseSettings(value: unknown): Settings | undefined {
  if (!isRecord(value)) return undefined;
  const { motion, sound, haptics } = value;
  if (
    !MOTION_LEVELS.includes(motion as MotionLevel) ||
    typeof sound !== "boolean" ||
    typeof haptics !== "boolean"
  ) {
    return undefined;
  }
  return { motion: motion as MotionLevel, sound, haptics };
}

/** Undefined when nothing (or nothing valid) is saved. */
export function loadSettings(storage: KeyValueStorage): Settings | undefined {
  return readJson(storage, SETTINGS_KEY, parseSettings);
}

export function saveSettings(
  storage: KeyValueStorage,
  settings: Settings,
): boolean {
  return writeJson(storage, SETTINGS_KEY, settings);
}
