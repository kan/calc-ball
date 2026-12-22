<script setup lang="ts">
/**
 * 控えの一覧 (DESIGN.md 9.5): the waiting bubbles in the order they come
 * out, three to a set taken off. Only to look at; the clock runs on.
 */
import { computed, ref } from "vue";
import { type BubbleId, type BubbleSet, REFILL_SIZE } from "../core/model";
import UiIcon from "./UiIcon.vue";
import { bubbleName, bubbleText } from "./labels";
import { useModalDialog } from "./modal-dialog";
import { bubbleStyles } from "./number-colors";

const props = defineProps<{
  bubbles: BubbleSet;
  /** The next first. */
  queue: readonly BubbleId[];
}>();
const emit = defineEmits<{ close: [] }>();

const dialog = ref<HTMLDialogElement>();
const { onCancel, onDialogClick } = useModalDialog(
  dialog,
  () => true,
  () => emit("close"),
);

const groups = computed(() => {
  const colors = bubbleStyles(props.bubbles.numbers);
  const items = props.queue.map((id) => ({
    id,
    text: bubbleText(props.bubbles, id),
    name: bubbleName(props.bubbles, id),
    color: colors[id],
  }));
  return Array.from({ length: items.length / REFILL_SIZE }, (_, i) =>
    items.slice(i * REFILL_SIZE, (i + 1) * REFILL_SIZE),
  );
});
</script>

<template>
  <dialog
    ref="dialog"
    class="queue-dialog"
    aria-labelledby="queue-title"
    @cancel="onCancel"
    @click="onDialogClick"
  >
    <div class="dialog-card">
      <header class="dialog-header">
        <h2 id="queue-title">控え {{ queue.length }} 個</h2>
        <button
          type="button"
          class="icon-button plain"
          aria-label="控えの一覧を閉じる"
          title="閉じる"
          @click="emit('close')"
        >
          <UiIcon name="close" />
        </button>
      </header>
      <p class="note">
        1 組消すごとに、上から 3 個ずつ盤面に出ます。時間は止まりません。
      </p>
      <ol class="queue-list">
        <li v-for="(group, i) in groups" :key="group[0].id">
          <span class="queue-turn">{{ i === 0 ? "次" : i + 1 }}</span>
          <span
            v-for="bubble in group"
            :key="bubble.id"
            :class="['queue-ball', { operator: !bubble.color }]"
            role="img"
            :aria-label="bubble.name"
          >
            <span class="face" :style="bubble.color">{{ bubble.text }}</span>
          </span>
        </li>
      </ol>
    </div>
  </dialog>
</template>
