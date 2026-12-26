<script setup lang="ts">
/**
 * No formula is left for the target (DESIGN.md 6.1). With the target hidden
 * the first choice is to work the target out again (13.3), and it does not
 * say that the target was wrong.
 */
import MascotFigure from "./MascotFigure.vue";

defineProps<{
  /** The target aimed at. */
  target: number;
  /** The true target is hidden. */
  provisional: boolean;
  /** Bubbles still wait to come out: the notice is about the board only. */
  queued: boolean;
}>();

const emit = defineEmits<{
  undo: [];
  undoMistake: [];
  restart: [];
  reveal: [];
}>();
</script>

<template>
  <section class="stuck-notice" role="status" aria-labelledby="stuck-title">
    <div class="stuck-head">
      <MascotFigure pose="stuck" />
      <h2 id="stuck-title">
        {{ queued ? "盤面に、" : "" }}{{ target }} を作れる式がなくなりました
      </h2>
    </div>
    <div v-if="provisional" class="stuck-actions">
      <button type="button" class="primary" @click="emit('restart')">
        推理し直す
      </button>
      <button type="button" @click="emit('undo')">1 組戻す</button>
      <button type="button" @click="emit('reveal')">答えを見る</button>
    </div>
    <div v-else class="stuck-actions">
      <button type="button" class="primary" @click="emit('undoMistake')">
        間違えた所まで戻す
      </button>
      <button type="button" @click="emit('undo')">1 組戻す</button>
      <button type="button" @click="emit('restart')">最初から</button>
    </div>
  </section>
</template>
