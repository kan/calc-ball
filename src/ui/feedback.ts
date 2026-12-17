/**
 * Sounds (Web Audio, no files) and vibration for what happens on the board.
 * Both are extras: no failure here may stop the game.
 */
import { type Settings } from "../core/settings";
import { requestVibration } from "./vibration";

export type FeedbackKind = "tap" | "pop" | "miss" | "clear";

interface Sound {
  readonly waveform: OscillatorType;
  readonly frequencies: readonly number[];
  readonly seconds: number;
  readonly gain: number;
}

const SOUNDS: Readonly<Record<FeedbackKind, Sound>> = {
  tap: {
    waveform: "sine",
    frequencies: [520, 700],
    seconds: 0.06,
    gain: 0.05,
  },
  pop: {
    waveform: "triangle",
    frequencies: [520, 780, 1170],
    seconds: 0.16,
    gain: 0.08,
  },
  miss: {
    waveform: "triangle",
    frequencies: [240, 180],
    seconds: 0.18,
    gain: 0.06,
  },
  clear: {
    waveform: "sine",
    frequencies: [523.25, 659.25, 783.99, 1046.5],
    seconds: 0.5,
    gain: 0.07,
  },
};

const VIBRATIONS: Readonly<Partial<Record<FeedbackKind, VibratePattern>>> = {
  pop: 18,
  miss: [12, 40, 12],
  clear: [20, 50, 20, 50, 40],
};

/** Made on the first sound, inside the player's own tap (iOS asks for it). */
let context: AudioContext | undefined;

function playSound({ waveform, frequencies, seconds, gain }: Sound): void {
  try {
    context ??= new AudioContext();
    if (context.state !== "running") void context.resume().catch(() => {});
    const now = context.currentTime;
    const oscillator = context.createOscillator();
    const volume = context.createGain();
    oscillator.type = waveform;
    frequencies.forEach((frequency, i) =>
      oscillator.frequency.setValueAtTime(
        frequency,
        now + (i * seconds) / frequencies.length,
      ),
    );
    volume.gain.setValueAtTime(0, now);
    volume.gain.linearRampToValueAtTime(gain, now + 0.005);
    volume.gain.linearRampToValueAtTime(0, now + seconds);
    oscillator.connect(volume);
    volume.connect(context.destination);
    oscillator.onended = () => volume.disconnect();
    oscillator.start(now);
    oscillator.stop(now + seconds);
  } catch {
    // No audio on this device, or not allowed now.
  }
}

export function giveFeedback(kind: FeedbackKind, settings: Settings): void {
  if (settings.sound) playSound(SOUNDS[kind]);
  const pattern = VIBRATIONS[kind];
  if (settings.haptics && pattern !== undefined) requestVibration(pattern);
}
