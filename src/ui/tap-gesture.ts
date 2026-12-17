/**
 * Recognizes a tap on a bubble (DESIGN.md chapter 7): the touch shows its
 * bubble, lifting chooses it, and sliding away calls it off. What a tap does
 * to the game is not decided here.
 */
import { type Point } from "./bubble-motion";

/** Sliding further than this calls the tap off. */
export const TAP_SLOP = 12;

export class TapGesture {
  private pointerId: number | undefined;
  private start: Point = { x: 0, y: 0 };
  private bubble: number | undefined;

  /** Whether a finger is on the board: all the bubbles wait meanwhile. */
  get holding(): boolean {
    return this.pointerId !== undefined;
  }

  /** The bubble lifting the finger now would choose. */
  get target(): number | undefined {
    return this.bubble;
  }

  /** False for a second finger, which is ignored. */
  down(pointerId: number, point: Point, bubble: number | undefined): boolean {
    if (this.holding) return false;
    this.pointerId = pointerId;
    this.start = point;
    this.bubble = bubble;
    return true;
  }

  move(pointerId: number, point: Point): void {
    if (pointerId !== this.pointerId) return;
    const distance = Math.hypot(point.x - this.start.x, point.y - this.start.y);
    // Sliding back does not bring the tap back.
    if (distance > TAP_SLOP) this.bubble = undefined;
  }

  /** The finger lifted: the bubble chosen, if any. */
  up(pointerId: number): number | undefined {
    if (pointerId !== this.pointerId) return undefined;
    const chosen = this.bubble;
    this.cancel();
    return chosen;
  }

  /** pointercancel, a lost capture or leaving the page: nothing is chosen. */
  cancel(pointerId: number | undefined = this.pointerId): void {
    if (pointerId !== this.pointerId) return;
    this.pointerId = undefined;
    this.bubble = undefined;
  }
}
