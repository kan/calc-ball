/**
 * How the bubbles drift and where they are (DESIGN.md chapter 8). Apart from
 * Vue: the board reads the positions once per frame and writes them to the
 * elements itself (src/ui/BubbleBoard.vue). Lengths are CSS pixels.
 */

export interface Point {
  readonly x: number;
  readonly y: number;
}

export interface Body {
  readonly id: number;
  readonly operator: boolean;
  radius: number;
  x: number;
  y: number;
  /** The direction, of length 1. The speed is worked out from `pace`. */
  ux: number;
  uy: number;
  /**
   * This bubble's share of the speed. They differ, so that bubbles on top of
   * each other do not travel together for ever.
   */
  readonly pace: number;
  /**
   * From 0 to 1 as a bubble that was waiting comes to the front: it pushes
   * the others away little by little, not all at once.
   */
  grown: number;
}

/** What the board shows of a bubble. */
export interface ShownBubble {
  readonly id: number;
  readonly operator: boolean;
}

export interface MotionState {
  /** The player's setting; 0 keeps the bubbles still. */
  readonly speed: number;
  /** The chosen bubbles stay where they are. */
  readonly selected: ReadonlySet<number>;
  /** Whether a number is chosen: the operators then wait to be picked. */
  readonly numberSelected: boolean;
}

/** Pixels per second at pace 1 and speed ×1. */
const BASE_SPEED = 16;
const MIN_PACE = 0.6;
const MAX_PACE = 1.7;
/** A frame after a hidden tab or a stall counts as this at most. */
const MAX_FRAME_MS = 50;

const MAX_RADIUS = 31;
const MIN_RADIUS = 17;
const OPERATOR_SCALE = 0.82;
/** The share of the board the bubbles may cover, so they can drift apart. */
const MAX_COVER = 0.46;
const PLACE_TRIES = 60;
const RELAX_PASSES = 240;
/** How long a waiting bubble takes to come to the front. */
const GROW_MS = 350;
/** A waiting bubble is drawn this much smaller. */
const WAITING_SCALE = 0.8;

/** A touch this far outside the edge still takes the bubble. */
export const TOUCH_MARGIN = 12;
/** Half of the 44px a target is at least, however small it looks. */
const MIN_TOUCH_RADIUS = 22;

/** The bubbles' radius for a board that starts with this many of them. */
export function numberRadius(
  width: number,
  height: number,
  numbers: number,
  operators: number,
): number {
  const weight = Math.PI * (numbers + operators * OPERATOR_SCALE ** 2);
  const fitting = Math.sqrt((width * height * MAX_COVER) / weight);
  return Math.max(MIN_RADIUS, Math.min(MAX_RADIUS, fitting));
}

/** The bubble a touch at the point means: the nearest one within reach. */
export function bubbleAt(
  bodies: Iterable<Body>,
  point: Point,
): number | undefined {
  let found: number | undefined;
  let nearest = Infinity;
  for (const body of bodies) {
    const distance = Math.hypot(body.x - point.x, body.y - point.y);
    const reach = Math.max(body.radius + TOUCH_MARGIN, MIN_TOUCH_RADIUS);
    if (distance <= reach && distance < nearest) {
      found = body.id;
      nearest = distance;
    }
  }
  return found;
}

/** The radius to draw: a waiting bubble is smaller, and grows as it comes. */
export function drawnRadius(body: Body, waiting = false): number {
  const grown = waiting ? 0 : body.grown;
  return body.radius * (WAITING_SCALE + (1 - WAITING_SCALE) * grown);
}

export class BubbleMotion {
  readonly bodies = new Map<number, Body>();
  /**
   * The bubbles that come next, behind the others (the prototype of
   * src/core/lab/). They stay where they are, and the others pass over them.
   */
  readonly waiting = new Map<number, Body>();
  private width = 0;
  private height = 0;

  /**
   * `counts` are the bubbles the board starts with: the size is kept as they
   * go. `random` need not be seeded, as positions are no part of the puzzle.
   */
  constructor(
    private readonly counts: {
      readonly numbers: number;
      readonly operators: number;
    },
    private readonly random: () => number = Math.random,
  ) {}

  /**
   * Fits the board's new size, keeping the bubbles about where they were.
   * `still` is as for `show`.
   */
  resize(width: number, height: number, still = false): void {
    if (width <= 0 || height <= 0) return;
    if (width === this.width && height === this.height) return;
    const scaleX = this.width > 0 ? width / this.width : 1;
    const scaleY = this.height > 0 ? height / this.height : 1;
    this.width = width;
    this.height = height;
    for (const body of [...this.bodies.values(), ...this.waiting.values()]) {
      body.x *= scaleX;
      body.y *= scaleY;
      body.radius = this.radiusOf(body.operator);
      body.grown = 1;
      this.keepInside(body);
    }
    this.relax(this.bodies.values());
    if (still) this.uncoverWaiting();
  }

  /** Keeps the waiting bubbles clear of the others, as nothing drifts off. */
  private uncoverWaiting(): void {
    if (this.waiting.size === 0) return;
    this.relax([...this.bodies.values(), ...this.waiting.values()]);
  }

  /**
   * Shows exactly these bubbles: the gone ones leave, new ones find a place.
   * One that was waiting comes to the front where it was, and one that goes
   * back to waiting stays there too.
   *
   * `still` is for bubbles that do not drift: nothing would uncover a waiting
   * one, so they are all kept apart, and at once.
   */
  show(
    bubbles: readonly ShownBubble[],
    waiting: readonly ShownBubble[] = [],
    still = false,
  ): void {
    const ids = new Set(bubbles.map(({ id }) => id));
    const waitingIds = new Set(waiting.map(({ id }) => id));
    for (const [id, body] of [...this.bodies]) {
      if (ids.has(id)) continue;
      this.bodies.delete(id);
      if (waitingIds.has(id)) this.waiting.set(id, body);
    }
    const added = bubbles.filter(({ id }) => !this.bodies.has(id));
    for (const bubble of added) {
      const body = this.waiting.get(bubble.id);
      if (body) body.grown = 0;
      this.bodies.set(bubble.id, body ?? this.place(bubble));
    }
    for (const id of [...this.waiting.keys()]) {
      if (!waitingIds.has(id)) this.waiting.delete(id);
    }
    if (still) for (const body of this.bodies.values()) body.grown = 1;
    if (added.length > 0) this.relax(this.bodies.values());
    for (const bubble of waiting) {
      if (this.waiting.has(bubble.id)) continue;
      this.waiting.set(bubble.id, this.place(bubble));
    }
    for (const body of this.waiting.values()) body.grown = 1;
    if (still) this.uncoverWaiting();
  }

  private radiusOf(operator: boolean): number {
    const { numbers, operators } = this.counts;
    const radius = numberRadius(this.width, this.height, numbers, operators);
    return operator ? radius * OPERATOR_SCALE : radius;
  }

  /** A bubble at the roomiest of some random places. */
  private place({ id, operator }: ShownBubble): Body {
    const radius = this.radiusOf(operator);
    const others = [...this.bodies.values(), ...this.waiting.values()];
    let best: Point = { x: this.width / 2, y: this.height / 2 };
    let most = -Infinity;
    for (let i = 0; i < PLACE_TRIES; i += 1) {
      const point = {
        x: radius + this.random() * Math.max(0, this.width - radius * 2),
        y: radius + this.random() * Math.max(0, this.height - radius * 2),
      };
      let room = Infinity;
      for (const other of others) {
        const gap =
          Math.hypot(other.x - point.x, other.y - point.y) -
          other.radius -
          radius;
        room = Math.min(room, gap);
      }
      if (room > most) {
        most = room;
        best = point;
      }
    }
    const angle = this.random() * Math.PI * 2;
    return {
      id,
      operator,
      radius,
      x: best.x,
      y: best.y,
      ux: Math.cos(angle),
      uy: Math.sin(angle),
      pace: MIN_PACE + this.random() * (MAX_PACE - MIN_PACE),
      grown: 1,
    };
  }

  /** Pushes bubbles apart where they stand, until none overlap (or enough). */
  private relax(which: Iterable<Body>): void {
    const bodies = [...which];
    for (let pass = 0; pass < RELAX_PASSES; pass += 1) {
      let moved = false;
      forEachPair(bodies, (a, b) => {
        if (separate(a, b, false, false, this.random)) moved = true;
      });
      for (const body of bodies) this.keepInside(body);
      if (!moved) return;
    }
  }

  private keepInside(body: Body): void {
    const { radius } = body;
    body.x = clamp(body.x, radius, Math.max(radius, this.width - radius));
    body.y = clamp(body.y, radius, Math.max(radius, this.height - radius));
  }

  /** One frame. */
  step(elapsedMs: number, state: MotionState): void {
    if (state.speed <= 0) return;
    const seconds = Math.min(Math.max(0, elapsedMs), MAX_FRAME_MS) / 1000;
    // Worked out anew each time, so a changed setting leaves no error behind.
    const speed =
      BASE_SPEED * state.speed * (state.selected.size > 0 ? 0.5 : 1);
    const bodies = [...this.bodies.values()];
    // One still coming to the front has to get clear of the others first.
    const coming = new Set(bodies.filter(({ grown }) => grown < 1));
    const isFixed = (body: Body) =>
      !coming.has(body) &&
      (state.selected.has(body.id) || (state.numberSelected && body.operator));
    for (const body of bodies) {
      if (body.grown < 1) {
        body.grown = Math.min(1, body.grown + (seconds * 1000) / GROW_MS);
      }
      if (isFixed(body)) continue;
      body.x += body.ux * body.pace * speed * seconds;
      body.y += body.uy * body.pace * speed * seconds;
      const { radius } = body;
      if (body.x < radius) body.ux = Math.abs(body.ux);
      if (body.x > this.width - radius) body.ux = -Math.abs(body.ux);
      if (body.y < radius) body.uy = Math.abs(body.uy);
      if (body.y > this.height - radius) body.uy = -Math.abs(body.uy);
    }
    forEachPair(bodies, (a, b) => {
      const aFixed = isFixed(a);
      const bFixed = isFixed(b);
      if (aFixed && bFixed) return;
      const normal = separate(a, b, aFixed, bFixed, this.random);
      if (normal) bounce(a, b, aFixed, bFixed, normal);
    });
    for (const body of bodies) if (!isFixed(body)) this.keepInside(body);
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function forEachPair(
  bodies: readonly Body[],
  visit: (a: Body, b: Body) => void,
): void {
  for (let i = 0; i < bodies.length; i += 1) {
    for (let j = i + 1; j < bodies.length; j += 1) visit(bodies[i], bodies[j]);
  }
}

/**
 * Moves two overlapping bubbles apart; a fixed one leaves it all to the
 * other. Gives the direction from a to b if they overlapped.
 */
function separate(
  a: Body,
  b: Body,
  aFixed: boolean,
  bFixed: boolean,
  random: () => number,
): Point | undefined {
  let dx = b.x - a.x;
  let dy = b.y - a.y;
  const reach = (a.radius + b.radius) * Math.min(a.grown, b.grown);
  let distance = Math.hypot(dx, dy);
  if (distance >= reach) return undefined;
  if (distance < 0.01) {
    // On the very same spot: any direction will do.
    const angle = random() * Math.PI * 2;
    dx = Math.cos(angle);
    dy = Math.sin(angle);
    distance = 0;
  } else {
    dx /= distance;
    dy /= distance;
  }
  const overlap = reach - distance;
  const aShare = aFixed ? 0 : bFixed ? 1 : 0.5;
  a.x -= dx * overlap * aShare;
  a.y -= dy * overlap * aShare;
  b.x += dx * overlap * (1 - aShare);
  b.y += dy * overlap * (1 - aShare);
  return { x: dx, y: dy };
}

/** Like billiard balls of one weight: the speeds along the line swap. */
function bounce(
  a: Body,
  b: Body,
  aFixed: boolean,
  bFixed: boolean,
  normal: Point,
): void {
  const along = (body: Body) => body.ux * normal.x + body.uy * normal.y;
  const aAlong = aFixed ? 0 : along(a) * a.pace;
  const bAlong = bFixed ? 0 : along(b) * b.pace;
  // Already parting.
  if (aAlong <= bAlong) return;
  if (aFixed || bFixed) {
    const body = aFixed ? b : a;
    turn(body, normal, -2 * along(body));
    return;
  }
  turn(a, normal, (bAlong - aAlong) / a.pace);
  turn(b, normal, (aAlong - bAlong) / b.pace);
}

/** Adds to the direction along the normal, and keeps it of length 1. */
function turn(body: Body, normal: Point, amount: number): void {
  const x = body.ux + normal.x * amount;
  const y = body.uy + normal.y * amount;
  const length = Math.hypot(x, y);
  if (length < 0.001) {
    const away = Math.sign(amount) || 1;
    body.ux = normal.x * away;
    body.uy = normal.y * away;
    return;
  }
  body.ux = x / length;
  body.uy = y / length;
}
