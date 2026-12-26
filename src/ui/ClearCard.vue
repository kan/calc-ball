<script setup lang="ts">
/** The board is empty: the result and the way on (DESIGN.md chapter 9). */
import { onMounted, ref } from "vue";
import { OPERATORS } from "../core/model";
import UiIcon from "./UiIcon.vue";
import { formatScore, formatSeconds } from "./format";
import { BALL_PALETTE, ballStyle } from "./number-colors";
import { prefersReducedMotion } from "./reduced-motion";

defineProps<{
  /** What to say the board was: its 難易度. */
  title: string;
  target: number;
  provisional: boolean;
  revealed: boolean;
  elapsedSeconds: number;
  hintsUsed: number;
  undoCount: number;
  /** This and the score are undefined for a play begun before they were. */
  missCount?: number;
  score?: number;
  busy: boolean;
}>();

const emit = defineEmits<{ next: []; choose: [] }>();

const nextButton = ref<HTMLButtonElement>();
onMounted(() => nextButton.value?.focus({ preventScroll: true }));

/** Confetti of small bubbles; none where less motion is asked for. */
const confetti = prefersReducedMotion()
  ? []
  : Array.from({ length: 28 }, (_, i) => ({
      style: {
        ...ballStyle(BALL_PALETTE[i % BALL_PALETTE.length]),
        left: `${Math.random() * 100}%`,
        "--size": `${8 + Math.random() * 14}px`,
        "--sway": `${Math.random() * 80 - 40}px`,
        animationDelay: `${Math.random() * 0.7}s`,
        animationDuration: `${1.8 + Math.random() * 1.4}s`,
      },
    }));
</script>

<template>
  <div class="clear-overlay">
    <div class="confetti" aria-hidden="true">
      <i v-for="(piece, i) in confetti" :key="i" :style="piece.style"></i>
    </div>
    <section class="clear-card" role="status" aria-labelledby="clear-title">
      <div class="clear-bubbles" aria-hidden="true">
        <span v-for="operator in OPERATORS" :key="operator" class="operator">
          <span class="face">{{ operator }}</span>
        </span>
      </div>
      <h2 id="clear-title">全部消えました！</h2>
      <p v-if="provisional" class="clear-answer">
        答えは <strong>{{ target }}</strong>
        <small v-if="revealed">（答えを見ました）</small>
      </p>
      <p v-if="score !== undefined" class="clear-score">
        スコア <strong>{{ formatScore(score) }}</strong>
      </p>
      <dl class="stats">
        <div>
          <dt>{{ title }}</dt>
          <dd>{{ formatSeconds(elapsedSeconds) }}</dd>
        </div>
        <div>
          <dt>ヒント</dt>
          <dd>{{ hintsUsed }}</dd>
        </div>
        <div v-if="missCount !== undefined">
          <dt>計算ミス</dt>
          <dd>{{ missCount }}</dd>
        </div>
        <div>
          <dt>戻した数</dt>
          <dd>{{ undoCount }}</dd>
        </div>
      </dl>
      <div class="clear-actions">
        <button type="button" @click="emit('choose')">
          <UiIcon name="difficulty" />難易度を変える
        </button>
        <button
          ref="nextButton"
          type="button"
          class="primary"
          :disabled="busy"
          @click="emit('next')"
        >
          <UiIcon name="next" />次の問題
        </button>
      </div>
    </section>
  </div>
</template>
