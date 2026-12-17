<script setup lang="ts">
/**
 * The hint's words, between the board and the controls so they never cover
 * the bubbles (DESIGN.md chapter 9). Not modal: the board stays usable, and
 * any move ends the hint.
 */
import { computed } from "vue";
import { lastStage } from "../core/hint";
import MascotFigure from "./MascotFigure.vue";
import UiIcon from "./UiIcon.vue";
import { hintText, nextHintLabel } from "./hint-view";
import { type OpenHint } from "./use-play";

const props = defineProps<{ open: OpenHint; target?: number }>();

const emit = defineEmits<{ next: []; close: [] }>();

const text = computed(() =>
  hintText(props.open.hint, props.open.stage, props.target),
);
const nextLabel = computed(() =>
  nextHintLabel(props.open.hint, props.open.stage),
);
</script>

<template>
  <section class="hint-panel" aria-labelledby="hint-title">
    <!-- One row and the text: every line here is taken from the board. -->
    <div class="hint-head">
      <MascotFigure pose="think" />
      <h2 id="hint-title">
        ヒント <small>{{ open.stage }} / {{ lastStage(open.hint) }}</small>
      </h2>
      <button
        v-if="nextLabel"
        type="button"
        class="primary"
        @click="emit('next')"
      >
        {{ nextLabel }}
      </button>
      <button
        type="button"
        class="icon-button plain"
        aria-label="ヒントを閉じる"
        title="閉じる"
        @click="emit('close')"
      >
        <UiIcon name="close" />
      </button>
    </div>
    <p role="status">{{ text }}</p>
  </section>
</template>
