<script setup lang="ts">
/**
 * The bubbles (DESIGN.md chapters 7 to 9). Vue renders which bubbles there
 * are; where they are is src/ui/bubble-motion.ts's, written to the elements
 * once per frame. The outer element only moves and the inner one only
 * scales: mixed, choosing a bubble would shift its centre.
 *
 * Give it a `key` per attempt, so a new board starts with fresh positions and
 * nothing of the old one (frames, timers) is left.
 */
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  shallowRef,
  watch,
} from "vue";
import {
  type BubbleId,
  type BubbleSet,
  isNumberBubble,
  setCount,
} from "../core/model";
import { type Selection, isSelected } from "../core/selection";
import { type MotionLevel } from "../core/settings";
import { BubbleMotion, type Point, bubbleAt } from "./bubble-motion";
import { bubbleName, bubbleText } from "./labels";
import { ballStyle, numberColors } from "./number-colors";
import { prefersReducedMotion } from "./reduced-motion";
import { TapGesture } from "./tap-gesture";

const props = defineProps<{
  bubbles: BubbleSet;
  /** The bubbles still on the board. */
  remaining: readonly BubbleId[];
  selection: Selection;
  /** The bubbles a hint or a lesson points at. */
  focus: ReadonlySet<BubbleId>;
  motion: MotionLevel;
  /** Off while READY covers the board or a dialog is open. */
  active: boolean;
  label: string;
}>();

const emit = defineEmits<{ choose: [id: BubbleId] }>();

const POP_MS = 420;

const field = ref<HTMLElement>();
const elements = new Map<BubbleId, HTMLElement>();
const motion = new BubbleMotion({
  numbers: props.bubbles.numbers.length,
  operators: setCount(props.bubbles),
});
const gesture = new TapGesture();
/** The bubble under the finger. */
const pressed = ref<BubbleId>();
/** Set once the board has a size, and so places for the bubbles. */
const placed = ref(false);
/** Bubbles that just went, shown bursting where they were. */
const bursts = shallowRef<
  readonly { key: number; id: BubbleId; x: number; y: number; size: number }[]
>([]);
let nextBurst = 0;
const burstTimers = new Set<ReturnType<typeof setTimeout>>();
let frame: number | undefined;
let lastFrame: number | undefined;
/** A bubble has the keyboard's focus: they all wait, so it can be followed. */
let keyboardHeld = false;
const observer = new ResizeObserver(measure);

const shown = computed(() =>
  props.remaining.map((id) => ({
    id,
    text: bubbleText(props.bubbles, id),
    name: bubbleName(props.bubbles, id),
    color: colorOf(id),
    selected: isSelected(props.selection, id),
    focused: props.focus.has(id),
  })),
);

const colors = computed(() => numberColors(props.bubbles.numbers));

/** The colour of a number; undefined for an operator, which has its own. */
function colorOf(id: BubbleId): Record<string, string> | undefined {
  const color = colors.value.get(props.bubbles.numbers[id]);
  return color && ballStyle(color);
}

function setElement(id: BubbleId, element: unknown): void {
  if (element instanceof HTMLElement) elements.set(id, element);
  else elements.delete(id);
}

/** Writes the positions to the elements. */
function draw(): void {
  for (const body of motion.bodies.values()) {
    const element = elements.get(body.id);
    if (!element) continue;
    const x = body.x - body.radius;
    const y = body.y - body.radius;
    element.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    element.style.setProperty("--size", `${body.radius * 2}px`);
  }
}

function arrange(): void {
  motion.show(
    props.remaining.map((id) => ({
      id,
      operator: !isNumberBubble(props.bubbles, id),
    })),
  );
  draw();
}

function measure(): void {
  const element = field.value;
  if (!element || element.clientWidth === 0 || element.clientHeight === 0) {
    return;
  }
  motion.resize(element.clientWidth, element.clientHeight);
  if (!placed.value) {
    placed.value = true;
    arrange();
  } else draw();
}

// --- frames -------------------------------------------------------------------

const moving = computed(() => props.active && props.motion > 0);

function onFrame(time: number): void {
  frame = requestAnimationFrame(onFrame);
  const elapsed = lastFrame === undefined ? 0 : time - lastFrame;
  lastFrame = time;
  if (gesture.holding || keyboardHeld || !placed.value) return;
  const { numbers, operator } = props.selection;
  const selected = new Set(numbers);
  if (operator !== undefined) selected.add(operator);
  motion.step(elapsed, {
    speed: props.motion,
    selected,
    numberSelected: numbers.length > 0,
  });
  draw();
}

function stopFrames(): void {
  if (frame !== undefined) cancelAnimationFrame(frame);
  frame = undefined;
  lastFrame = undefined;
}

watch(moving, (on) => {
  stopFrames();
  if (on) frame = requestAnimationFrame(onFrame);
});

watch(
  () => props.active,
  (active) => {
    if (!active) cancelTouch();
  },
);

watch(
  () => props.remaining,
  async (now, before) => {
    const left = new Set(now);
    const gone = before.filter((id) => !left.has(id));
    // The focused bubble going would drop the keyboard's place on the page.
    const focusedWent = gone.some(
      (id) => elements.get(id) === document.activeElement,
    );
    if (gone.length > 0 && placed.value && !prefersReducedMotion()) burst(gone);
    await nextTick();
    if (placed.value) arrange();
    if (focusedWent && now.length > 0) {
      const next = now.find((id) => id > gone[0]) ?? now[now.length - 1];
      elements.get(next)?.focus();
    }
  },
);

function burst(gone: readonly BubbleId[]): void {
  const added = gone.flatMap((id) => {
    const body = motion.bodies.get(id);
    if (!body) return [];
    nextBurst += 1;
    const { x, y, radius } = body;
    return [
      { key: nextBurst, id, x: x - radius, y: y - radius, size: radius * 2 },
    ];
  });
  bursts.value = [...bursts.value, ...added];
  const timer = setTimeout(() => {
    burstTimers.delete(timer);
    bursts.value = bursts.value.filter((item) => !added.includes(item));
  }, POP_MS);
  burstTimers.add(timer);
}

// --- input --------------------------------------------------------------------

function pointOf(event: PointerEvent): Point {
  const box = field.value!.getBoundingClientRect();
  return { x: event.clientX - box.left, y: event.clientY - box.top };
}

function onPointerDown(event: PointerEvent): void {
  if (!props.active || event.button !== 0) return;
  // On to pointing: a touch would not take the focus away by itself, and the
  // bubbles wait as long as one of them has it.
  if (keyboardHeld) (document.activeElement as HTMLElement | null)?.blur();
  const point = pointOf(event);
  const bubble = bubbleAt(motion.bodies.values(), point);
  if (!gesture.down(event.pointerId, point, bubble)) return;
  try {
    field.value!.setPointerCapture(event.pointerId);
  } catch {
    // The pointer is already gone; its up or cancel still comes.
  }
  pressed.value = gesture.target;
}

function onPointerMove(event: PointerEvent): void {
  gesture.move(event.pointerId, pointOf(event));
  pressed.value = gesture.target;
}

function onPointerUp(event: PointerEvent): void {
  const chosen = gesture.up(event.pointerId);
  pressed.value = gesture.target;
  if (chosen !== undefined && motion.bodies.has(chosen)) {
    emit("choose", chosen);
  }
}

/** pointercancel and lostpointercapture: the bubbles must not stay held. */
function onPointerLost(event: PointerEvent): void {
  gesture.cancel(event.pointerId);
  pressed.value = gesture.target;
}

/**
 * A touch chooses on pointerup, which may change the page. The click the
 * browser makes after it would land on whatever came there.
 */
function onTouchEnd(event: TouchEvent): void {
  if (event.cancelable) event.preventDefault();
}

function cancelTouch(): void {
  gesture.cancel();
  pressed.value = undefined;
}

/**
 * A key or a screen reader pressed the button itself: the bubbles take no
 * pointer events (styles.css), so a tap never comes here.
 */
function onClick(id: BubbleId): void {
  if (props.active) emit("choose", id);
}

function onFocusIn(event: FocusEvent): void {
  keyboardHeld = (event.target as HTMLElement).matches(":focus-visible");
}

onMounted(() => {
  measure();
  observer.observe(field.value!);
  window.addEventListener("blur", cancelTouch);
  if (moving.value) frame = requestAnimationFrame(onFrame);
});

onBeforeUnmount(() => {
  stopFrames();
  observer.disconnect();
  window.removeEventListener("blur", cancelTouch);
  for (const timer of burstTimers) clearTimeout(timer);
});
</script>

<template>
  <div
    ref="field"
    class="bubble-board"
    role="group"
    :aria-label="label"
    @pointerdown="onPointerDown"
    @pointermove="onPointerMove"
    @pointerup="onPointerUp"
    @pointercancel="onPointerLost"
    @lostpointercapture="onPointerLost"
    @touchend="onTouchEnd"
    @contextmenu.prevent
    @focusin="onFocusIn"
    @focusout="keyboardHeld = false"
  >
    <button
      v-for="bubble in shown"
      v-show="placed"
      :key="bubble.id"
      :ref="(element) => setElement(bubble.id, element)"
      type="button"
      :class="[
        'bubble',
        {
          operator: !bubble.color,
          selected: bubble.selected,
          focused: bubble.focused,
          pressed: pressed === bubble.id,
        },
      ]"
      :aria-label="bubble.name"
      :aria-pressed="bubble.selected"
      @click="onClick(bubble.id)"
    >
      <span class="face" :style="bubble.color">{{ bubble.text }}</span>
    </button>
    <span
      v-for="item in bursts"
      :key="`burst-${item.key}`"
      :class="['bubble', 'burst', { operator: !colorOf(item.id) }]"
      :style="{
        transform: `translate3d(${item.x}px, ${item.y}px, 0)`,
        '--size': `${item.size}px`,
      }"
      aria-hidden="true"
    >
      <span class="face" :style="colorOf(item.id)">{{
        bubbleText(bubbles, item.id)
      }}</span>
    </span>
  </div>
</template>
