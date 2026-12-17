import { describe, expect, it } from "vitest";
import { TAP_SLOP, TapGesture } from "../src/ui/tap-gesture";

const at = (x: number, y = 0) => ({ x, y });

describe("a tap (DESIGN.md chapter 7)", () => {
  it("shows its bubble at once and chooses it on lifting", () => {
    const gesture = new TapGesture();
    expect(gesture.down(1, at(0), 7)).toBe(true);
    expect(gesture.holding).toBe(true);
    expect(gesture.target).toBe(7);
    gesture.move(1, at(TAP_SLOP));
    expect(gesture.up(1)).toBe(7);
    expect(gesture.holding).toBe(false);
  });

  it("is called off by sliding away, even when the finger comes back", () => {
    const gesture = new TapGesture();
    gesture.down(1, at(0), 7);
    gesture.move(1, at(TAP_SLOP + 1));
    expect(gesture.target).toBeUndefined();
    // The bubbles wait until the finger lifts all the same.
    expect(gesture.holding).toBe(true);
    gesture.move(1, at(0));
    expect(gesture.up(1)).toBeUndefined();
    expect(gesture.holding).toBe(false);
  });

  it("holds the bubbles on an empty spot too, choosing nothing", () => {
    const gesture = new TapGesture();
    gesture.down(1, at(0), undefined);
    expect(gesture.holding).toBe(true);
    expect(gesture.up(1)).toBeUndefined();
  });

  it("ignores a second finger", () => {
    const gesture = new TapGesture();
    gesture.down(1, at(0), 7);
    expect(gesture.down(2, at(50), 8)).toBe(false);
    gesture.move(2, at(500));
    expect(gesture.up(2)).toBeUndefined();
    gesture.cancel(2);
    expect(gesture.up(1)).toBe(7);
  });

  it("lets go without choosing when the touch is cancelled", () => {
    const gesture = new TapGesture();
    gesture.down(1, at(0), 7);
    gesture.cancel(1);
    expect(gesture.holding).toBe(false);
    expect(gesture.up(1)).toBeUndefined();
    expect(gesture.down(2, at(0), 8)).toBe(true);
  });

  it("is not undone by the lost capture that follows lifting", () => {
    const gesture = new TapGesture();
    gesture.down(1, at(0), 7);
    expect(gesture.up(1)).toBe(7);
    gesture.down(2, at(0), 8);
    gesture.cancel(1);
    expect(gesture.up(2)).toBe(8);
  });
});
