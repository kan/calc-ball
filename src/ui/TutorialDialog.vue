<script setup lang="ts">
/**
 * The tutorial: the lesson of src/core/tutorial.ts, played on the same board
 * and formula bar as a puzzle. Nothing here reaches the records or the clock.
 */
import { computed, ref, shallowRef } from "vue";
import * as Play from "../core/play";
import { bubblesFor } from "../core/rules";
import { type Settings } from "../core/settings";
import {
  TUTORIAL_PUZZLE,
  TUTORIAL_STEPS,
  type TutorialStep,
  canChoose,
} from "../core/tutorial";
import BubbleBoard from "./BubbleBoard.vue";
import FormulaBar from "./FormulaBar.vue";
import MascotFigure from "./MascotFigure.vue";
import UiIcon from "./UiIcon.vue";
import { giveFeedback } from "./feedback";
import { useModalDialog } from "./modal-dialog";
import { useFormula } from "./use-formula";

const props = defineProps<{
  /** Opened by itself on a first visit: asks first. */
  firstVisit: boolean;
  settings: Settings;
}>();
const emit = defineEmits<{ close: [] }>();

const WORDS: Readonly<
  Record<TutorialStep["id"], { title: string; text: string }>
> = {
  add: {
    title: "目標の数を作る",
    text: "数字 2 つと演算子 1 つで、目標の 10 を作ります。光っている 7 と ＋ と 3 を選んでください。順番は自由です。",
  },
  subtract: {
    title: "大きい数から引く",
    text: "引き算と割り算は、いつも大きい数から計算します。13 と − と 3 を、好きな順に選んでください。",
  },
  undo: {
    title: "元に戻す",
    text: "組み合わせを間違えたら、元に戻せます。何度使っても減点されません。下の「元に戻す」を押してください。",
  },
  redo: {
    title: "やり直す",
    text: "戻しすぎたら「やり直す」で進められます。押してください。",
  },
  large: {
    title: "大きい数から見る",
    text: "目標より大きい数は、足し算とかけ算に使えないので、相手が少なくなります。40 の相手は 4 だけです。40 ÷ 4 を作ってください。",
  },
  last: {
    title: "最後の 1 組",
    text: "相手が 1 つしかない組から消していくと、最後まで消しきれます。残りを全部消してください。",
  },
};

const puzzle = shallowRef(TUTORIAL_PUZZLE);
const phase = ref<"intro" | "step" | "done">(
  props.firstVisit ? "intro" : "step",
);
const index = ref(0);
const board = shallowRef(Play.newBoard("normal"));
const step = computed(() => TUTORIAL_STEPS[index.value]);
const remaining = computed(() => Play.remaining(puzzle.value, board.value));
const focus = computed<ReadonlySet<number>>(() => {
  const current = step.value;
  if (phase.value !== "step" || current.action !== "formula") return new Set();
  return new Set(bubblesFor(puzzle.value, remaining.value, current.formula));
});

const formula = useFormula({
  puzzle,
  judge: (move) => Play.judge(puzzle.value, board.value, move),
  accept: (move) => advance(Play.takeOff(board.value, move)),
  feedback: (kind) => giveFeedback(kind, props.settings),
});

const dialog = ref<HTMLDialogElement>();
const { onCancel, onDialogClick } = useModalDialog(
  dialog,
  () => true,
  () => emit("close"),
);

function advance(next: Play.PlayBoard): void {
  formula.clear();
  board.value = next;
  if (index.value < TUTORIAL_STEPS.length - 1) {
    index.value += 1;
    giveFeedback("pop", props.settings);
  } else {
    phase.value = "done";
    giveFeedback("clear", props.settings);
  }
}

function choose(id: number): void {
  if (phase.value !== "step") return;
  if (canChoose(step.value, id)) formula.choose(id);
  else formula.say("光っているところを押してください");
}

function undo(): void {
  advance(Play.undo(board.value));
}

function redo(): void {
  advance(Play.redo(board.value));
}
</script>

<template>
  <dialog
    ref="dialog"
    class="tutorial-dialog"
    aria-labelledby="tutorial-title"
    @cancel="onCancel"
    @click="onDialogClick"
  >
    <div class="dialog-card">
      <header class="dialog-header">
        <h2 id="tutorial-title">
          <template v-if="phase === 'intro'">遊び方を見ますか？</template>
          <template v-else-if="phase === 'done'">全部消えました！</template>
          <template v-else>{{ WORDS[step.id].title }}</template>
        </h2>
        <small v-if="phase === 'step'" class="tutorial-count">
          {{ index + 1 }} / {{ TUTORIAL_STEPS.length }}
        </small>
        <button
          type="button"
          class="icon-button plain"
          aria-label="遊び方を閉じる"
          title="閉じる"
          @click="emit('close')"
        >
          <UiIcon name="close" />
        </button>
      </header>

      <template v-if="phase === 'intro'">
        <div class="tutorial-intro">
          <MascotFigure />
          <p>
            小さな盤面を実際に操作しながら覚えます。1
            分ほどで終わります。あとからメニューの「遊び方」でも始められます。
          </p>
        </div>
        <div class="dialog-actions">
          <button type="button" @click="emit('close')">あとで</button>
          <button
            type="button"
            class="primary"
            autofocus
            @click="phase = 'step'"
          >
            見る
          </button>
        </div>
      </template>

      <template v-else-if="phase === 'step'">
        <p class="tutorial-text" role="status">{{ WORDS[step.id].text }}</p>
        <FormulaBar
          :bubbles="puzzle"
          :remaining="remaining"
          :selection="formula.selection.value"
          :judged="formula.judged.value"
          :target="puzzle.target"
          :provisional="false"
          :disabled="false"
          @choose="choose"
        />
        <div class="tutorial-board board-frame">
          <BubbleBoard
            :bubbles="puzzle"
            :remaining="remaining"
            :selection="formula.selection.value"
            :focus="focus"
            :motion="settings.motion > 1 ? 1 : settings.motion"
            :active="true"
            label="練習の盤面"
            @choose="choose"
          />
          <p v-if="formula.notice.value" class="board-toast" role="status">
            {{ formula.notice.value }}
          </p>
        </div>
        <div class="tutorial-actions">
          <button
            type="button"
            :class="{ primary: step.action === 'undo' }"
            :disabled="step.action !== 'undo'"
            @click="undo"
          >
            <UiIcon name="undo" />元に戻す
          </button>
          <button
            type="button"
            :class="{ primary: step.action === 'redo' }"
            :disabled="step.action !== 'redo'"
            @click="redo"
          >
            <UiIcon name="redo" />やり直す
          </button>
        </div>
      </template>

      <template v-else>
        <div class="tutorial-intro">
          <MascotFigure pose="happy" />
          <p role="status">
            これで基本はおしまいです。迷ったら、電球のボタンでヒントを見られます。
          </p>
        </div>
        <div class="dialog-actions">
          <button type="button" class="primary" @click="emit('close')">
            遊ぶ
          </button>
        </div>
      </template>
    </div>
  </dialog>
</template>
