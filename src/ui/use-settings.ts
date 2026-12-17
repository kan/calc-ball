import { type Ref, shallowRef, watch } from "vue";
import {
  type DifficultyChoice,
  DEFAULT_CHOICE,
  loadChoice,
  saveChoice,
} from "../core/choice";
import {
  type Settings,
  defaultSettings,
  loadSettings,
  saveSettings,
} from "../core/settings";
import { browserStorage } from "./browser-storage";
import { prefersReducedMotion } from "./reduced-motion";

/** The device's settings, saved whenever they change. */
export function useSettings(): Ref<Settings> {
  const storage = browserStorage();
  const settings = shallowRef<Settings>(
    (storage && loadSettings(storage)) ??
      defaultSettings(prefersReducedMotion()),
  );
  watch(settings, (value) => {
    if (storage) saveSettings(storage, value);
  });
  return settings;
}

/** What the next puzzle is made as, saved whenever the player changes it. */
export function useChoice(): Ref<DifficultyChoice> {
  const storage = browserStorage();
  const choice = shallowRef<DifficultyChoice>(
    (storage && loadChoice(storage)) ?? DEFAULT_CHOICE,
  );
  watch(choice, (value) => {
    if (storage) saveChoice(storage, value);
  });
  return choice;
}
