<script setup lang="ts">
/**
 * The target, the formula being made and what is left (DESIGN.md chapter 9).
 * A chosen number or operator in the slots can be tapped to let it go.
 */
import { computed } from "vue";
import {
  type BubbleId,
  type BubbleSet,
  OPERATORS,
  REFILL_SIZE,
  type TargetRange,
} from "../core/model";
import { poolOf } from "../core/rules";
import { type Selection, formulaSlots } from "../core/selection";
import { OPERATOR_NAMES, bubbleName, bubbleText } from "./labels";
import { type JudgedFormula } from "./use-formula";

const props = defineProps<{
  bubbles: BubbleSet;
  /** Every bubble not yet taken off, the waiting ones too. */
  remaining: readonly BubbleId[];
  /** 控え: those still to come out, the next first; none on most boards. */
  queue?: readonly BubbleId[];
  selection: Selection;
  judged?: JudgedFormula;
  /** Undefined shows 「？」: the first formula decides it. */
  target?: number;
  /** Where a target not decided yet lies. */
  targets?: TargetRange;
  /** The true target is hidden: the one shown is provisional. */
  provisional: boolean;
  disabled: boolean;
}>();

const emit = defineEmits<{ choose: [id: BubbleId]; openQueue: [] }>();

/** The next ones are only drawn on the board, so a reader gets them here. */
const queueName = computed(() => {
  const queue = props.queue ?? [];
  const next = queue
    .slice(0, REFILL_SIZE)
    .map((id) => bubbleName(props.bubbles, id))
    .join("、");
  return `控え ${queue.length} 個。次は ${next}。一覧を見る`;
});

/** The formula just judged stays in the slots for a moment. */
const slots = computed(
  () => props.judged?.move ?? formulaSlots(props.bubbles, props.selection),
);

const result = computed(() => {
  if (!props.judged) return "";
  return props.judged.answer === undefined ? "×" : String(props.judged.answer);
});

const spoken = computed(() => {
  if (!props.judged) return "";
  const formula = props.judged.move
    .map((id) => bubbleName(props.bubbles, id))
    .join(" ");
  const { answer, matches } = props.judged;
  if (answer === undefined) return `${formula} は割り切れません`;
  return `${formula} は ${answer}。${matches ? "消えました" : "目標と違います"}`;
});

const operatorsLeft = computed(() => {
  const { operators } = poolOf(props.bubbles, props.remaining);
  return OPERATORS.map((operator, i) => ({ operator, count: operators[i] }));
});

const targetName = computed(() => {
  if (props.target === undefined) {
    const { targets } = props;
    return `目標はまだ分かりません${targets ? `。答えは ${targets.min} から ${targets.max} です` : ""}`;
  }
  return `${props.provisional ? "仮の目標" : "目標"} ${props.target}`;
});
</script>

<template>
  <section class="formula-bar" aria-label="目標と式">
    <div class="formula-row">
      <p
        class="target"
        :class="{ provisional }"
        role="img"
        :aria-label="targetName"
      >
        <small v-if="target === undefined && targets"
          >目標 {{ targets.min }}〜{{ targets.max }}</small
        >
        <small v-else>{{ provisional ? "仮の目標" : "目標" }}</small>
        <strong>{{ target ?? "？" }}</strong>
      </p>
      <div
        class="slots"
        :class="{
          miss: judged && !judged.matches,
          hit: judged?.matches,
        }"
      >
        <template v-for="(id, i) in slots" :key="i">
          <button
            v-if="id !== undefined"
            type="button"
            class="slot filled"
            :class="{ 'slot-operator': i === 1 }"
            :disabled="disabled || judged !== undefined"
            :aria-label="`${bubbleName(bubbles, id)} の選択を外す`"
            @click="emit('choose', id)"
          >
            {{ bubbleText(bubbles, id) }}
          </button>
          <span
            v-else
            class="slot"
            :class="{ 'slot-operator': i === 1 }"
            aria-hidden="true"
          ></span>
        </template>
        <span class="equals" aria-hidden="true">=</span>
        <span class="slot result" aria-hidden="true">{{ result }}</span>
        <span class="visually-hidden" role="status">{{ spoken }}</span>
      </div>
    </div>
    <div class="left-row">
      <span class="left-count">残り {{ remaining.length }}</span>
      <button
        v-if="queue?.length"
        type="button"
        class="queue-button"
        :disabled="disabled"
        :aria-label="queueName"
        aria-haspopup="dialog"
        @click="emit('openQueue')"
      >
        控え {{ queue.length }} 個
      </button>
      <ul class="operators-left" aria-label="残っている演算子">
        <li
          v-for="{ operator, count } in operatorsLeft"
          :key="operator"
          :class="{ none: count === 0 }"
          :aria-label="`${OPERATOR_NAMES[operator]} ${count} 個`"
        >
          <b aria-hidden="true">{{ operator }}</b><span aria-hidden="true">{{
            count
          }}</span>
        </li>
      </ul>
    </div>
  </section>
</template>
