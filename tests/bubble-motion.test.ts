import { describe, expect, it } from "vitest";
import { createWideSeededRandom } from "../src/core/random";
import {
  type Body,
  BubbleMotion,
  type MotionState,
  TOUCH_MARGIN,
  bubbleAt,
} from "../src/ui/bubble-motion";

const DRIFTING: MotionState = {
  speed: 1.5,
  selected: new Set(),
  numberSelected: false,
};

function board(
  seed: string,
  { width = 336, height = 420, sets = 12 } = {},
): BubbleMotion {
  const random = createWideSeededRandom(seed);
  const motion = new BubbleMotion({ numbers: sets * 2, operators: sets }, () =>
    random.next(),
  );
  motion.resize(width, height);
  motion.show(
    Array.from({ length: sets * 3 }, (_, id) => ({
      id,
      operator: id >= sets * 2,
    })),
  );
  return motion;
}

const places = (motion: BubbleMotion) =>
  [...motion.bodies.values()].map(({ x, y }) => [x, y]);

/** The deepest any bubble reaches into another, in shares of the smaller. */
function deepestOverlap(motion: BubbleMotion): number {
  const bodies = [...motion.bodies.values()];
  let deepest = 0;
  for (const a of bodies) {
    for (const b of bodies) {
      if (a.id >= b.id) continue;
      const gap = a.radius + b.radius - Math.hypot(a.x - b.x, a.y - b.y);
      deepest = Math.max(deepest, gap / Math.min(a.radius, b.radius));
    }
  }
  return deepest;
}

function expectInside(motion: BubbleMotion, width: number, height: number) {
  for (const { x, y, radius } of motion.bodies.values()) {
    expect(x).toBeGreaterThanOrEqual(radius - 0.001);
    expect(x).toBeLessThanOrEqual(width - radius + 0.001);
    expect(y).toBeGreaterThanOrEqual(radius - 0.001);
    expect(y).toBeLessThanOrEqual(height - radius + 0.001);
  }
}

describe("the bubbles' places", () => {
  it.each([
    [336, 420],
    [296, 300],
    [536, 600],
  ])("leaves no centre hidden on a %i × %i board", (width, height) => {
    for (let i = 0; i < 20; i += 1) {
      const motion = board(`place-${i}`, { width, height });
      expectInside(motion, width, height);
      // Below 1, no bubble covers another's centre; they barely touch.
      expect(deepestOverlap(motion)).toBeLessThan(0.1);
    }
  });

  it("keeps the bubbles apart through a resize, and while they drift", () => {
    const motion = board("resize");
    motion.resize(336, 300);
    expectInside(motion, 336, 300);
    expect(deepestOverlap(motion)).toBeLessThan(0.1);
    for (let i = 0; i < 1200; i += 1) {
      motion.step(16, { ...DRIFTING, speed: 4 });
      expectInside(motion, 336, 300);
    }
    expect(deepestOverlap(motion)).toBeLessThan(0.5);
  });

  it("drops the bubbles that went and finds room for those that return", () => {
    const motion = board("return");
    const before = new Map(
      [...motion.bodies].map(([id, { x, y }]) => [id, { x, y }]),
    );
    const all = [...motion.bodies.values()].map(({ id, operator }) => ({
      id,
      operator,
    }));
    motion.show(all.slice(3));
    expect(motion.bodies.size).toBe(33);
    expect(motion.bodies.get(5)).toMatchObject(before.get(5)!);
    motion.show(all);
    expect(motion.bodies.size).toBe(36);
    expect(deepestOverlap(motion)).toBeLessThan(0.1);
  });
});

describe("piles (the prototype of src/core/lab/)", () => {
  it("puts the next bubble of a pile where the one above it was", () => {
    const random = createWideSeededRandom("piles");
    const motion = new BubbleMotion({ numbers: 4, operators: 2 }, () =>
      random.next(),
    );
    motion.resize(336, 420);
    motion.show([
      { id: 0, operator: false, pad: 0.75, group: 0 },
      { id: 4, operator: true, group: 1 },
    ]);
    const { x, y } = motion.bodies.get(0)!;
    motion.show([
      { id: 1, operator: false, group: 0 },
      { id: 4, operator: true, group: 1 },
    ]);
    expect(motion.bodies.has(0)).toBe(false);
    expect(motion.bodies.get(1)).toMatchObject({ x, y, pad: 0 });
  });

  it("keeps the room of a pile free of the others", () => {
    const random = createWideSeededRandom("room");
    const motion = new BubbleMotion({ numbers: 4, operators: 2 }, () =>
      random.next(),
    );
    motion.resize(200, 200);
    motion.show([
      { id: 0, operator: false, pad: 1.5, group: 0 },
      { id: 1, operator: false, group: 1 },
    ]);
    const [a, b] = [motion.bodies.get(0)!, motion.bodies.get(1)!];
    const distance = Math.hypot(a.x - b.x, a.y - b.y);
    expect(distance).toBeGreaterThanOrEqual(a.radius * 2.5 + b.radius - 0.01);
  });
});

describe("the drift (DESIGN.md chapter 8)", () => {
  it("stands still at speed 0", () => {
    const motion = board("still");
    const before = places(motion);
    motion.step(16, { ...DRIFTING, speed: 0 });
    expect(places(motion)).toEqual(before);
  });

  /** How far the bubble goes in a frame, on a board of its own. */
  function strideOf(state: Partial<MotionState>, elapsed = 16): number {
    const motion = new BubbleMotion({ numbers: 2, operators: 1 }, () => 0.5);
    motion.resize(1000, 1000);
    motion.show([{ id: 0, operator: false }]);
    const { x, y } = motion.bodies.get(0)!;
    motion.step(elapsed, { ...DRIFTING, ...state });
    const after = motion.bodies.get(0)!;
    return Math.hypot(after.x - x, after.y - y);
  }

  it("goes at half the speed while something is chosen", () => {
    expect(strideOf({ selected: new Set([9]) })).toBeCloseTo(strideOf({}) / 2);
  });

  it("does not jump after a stall", () => {
    expect(strideOf({}, 60_000)).toBeCloseTo(strideOf({}, 50));
  });

  it("holds the chosen bubbles, and the operators once a number is chosen", () => {
    const motion = board("hold");
    const before = new Map(
      [...motion.bodies].map(([id, { x, y }]) => [id, { x, y }]),
    );
    for (let i = 0; i < 200; i += 1) {
      motion.step(16, {
        speed: 4,
        selected: new Set([0]),
        numberSelected: true,
      });
    }
    for (const id of [0, 24, 30, 35]) {
      expect(motion.bodies.get(id)).toMatchObject(before.get(id)!);
    }
    const moved = motion.bodies.get(1)!;
    expect([moved.x, moved.y]).not.toEqual([
      before.get(1)!.x,
      before.get(1)!.y,
    ]);
  });

  it("keeps each direction a unit long, however often they bounce", () => {
    const motion = board("bounce");
    for (let i = 0; i < 2000; i += 1) {
      motion.step(16, { ...DRIFTING, speed: 4 });
    }
    for (const { ux, uy } of motion.bodies.values()) {
      expect(Math.hypot(ux, uy)).toBeCloseTo(1);
    }
  });
});

describe("which bubble a touch means (DESIGN.md chapter 7)", () => {
  const body = (id: number, x: number, y: number, radius = 26): Body => ({
    id,
    operator: false,
    radius,
    x,
    y,
    ux: 1,
    uy: 0,
    pace: 1,
  });

  it("takes the nearest centre", () => {
    const bodies = [body(1, 100, 100), body(2, 140, 100)];
    expect(bubbleAt(bodies, { x: 119, y: 100 })).toBe(1);
    expect(bubbleAt(bodies, { x: 121, y: 100 })).toBe(2);
  });

  it("reaches a little outside the edge, and no further", () => {
    const bodies = [body(1, 100, 100)];
    const edge = 100 + 26 + TOUCH_MARGIN;
    expect(bubbleAt(bodies, { x: edge, y: 100 })).toBe(1);
    expect(bubbleAt(bodies, { x: edge + 1, y: 100 })).toBeUndefined();
  });

  it("gives a small bubble a target of 44px", () => {
    expect(bubbleAt([body(1, 100, 100, 5)], { x: 122, y: 100 })).toBe(1);
  });

  it("takes the bubble touched over a nearer one out of reach", () => {
    const bodies = [body(1, 100, 100, 8), body(2, 160, 100, 40)];
    // 29 from the small one's centre (its reach is 22), 31 from the large.
    expect(bubbleAt(bodies, { x: 129, y: 100 })).toBe(2);
  });
});
