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

/**
 * `bubbles` are the ones to choose. A step without them is done with its
 * button, named as under the real board (App.vue) so it is found again there.
 */
const WORDS: Readonly<
  Record<TutorialStep["id"], { title: string; text: string; bubbles?: string }>
> = {
  add: {
    title: "目標の数を作る",
    text: "数字 2 つと演算子 1 つで、目標の 10 を作ります。選ぶ順番は自由です。",
    bubbles: "7 と ＋ と 3",
  },
  subtract: {
    title: "大きい数から引く",
    text: "引き算と割り算は、いつも大きい数から計算します。どの順に選んでも 13 − 3 です。",
    bubbles: "13 と − と 3",
  },
  undo: {
    title: "間違えたら戻す",
    text: "組み合わせを間違えたら、1 組ずつ戻せます。何度使っても減点されません。",
  },
  redo: {
    title: "戻しすぎたらやり直す",
    text: "13 と − と 3 が盤面に戻りました。戻しすぎたときは、もう一度進められます。",
  },
  large: {
    title: "大きい数から見る",
    text: "目標より大きい数は、足し算とかけ算に使えないので、相手が少なくなります。40 の相手は 4 だけです。",
    bubbles: "40 と ÷ と 4",
  },
  last: {
    title: "最後の 1 組",
    text: "相手が 1 つしかない組から消していくと、最後まで消しきれます。",
    bubbles: "5 と × と 2",
  },
};

const BUTTONS = { undo: "戻す", redo: "やり直す" } as const;

const puzzle = shallowRef(TUTORIAL_PUZZLE);
const phase = ref<"intro" | "step" | "done">(
  props.firstVisit ? "intro" : "step",
);
const index = ref(0);
const board = shallowRef(Play.newBoard());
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
  // What was said about the last step does not fit the next one.
  formula.say("");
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
  const current = step.value;
  if (canChoose(current, id)) formula.choose(id);
  else if (current.action === "formula") {
    formula.say("光っているバブルを押してください");
  } else {
    formula.say(`盤面の下の「${BUTTONS[current.action]}」を押してください`);
  }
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
        <div class="tutorial-text" role="status">
          <p>{{ WORDS[step.id].text }}</p>
          <p class="tutorial-task">
            <template v-if="step.action === 'formula'">
              光っている {{ WORDS[step.id].bubbles }} を選んでください。
            </template>
            <template v-else>
              盤面の下で光っている
              <span class="tutorial-button-name"
                ><UiIcon :name="step.action" />{{ BUTTONS[step.action] }}</span
              >
              を押してください。
            </template>
          </p>
        </div>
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
        <div
          class="tutorial-actions"
          :class="{ pinned: step.action !== 'formula' }"
        >
          <button
            type="button"
            :class="{ 'primary beckoning': step.action === 'undo' }"
            :disabled="step.action !== 'undo'"
            @click="undo"
          >
            <UiIcon name="undo" />{{ BUTTONS.undo }}
          </button>
          <button
            type="button"
            :class="{ 'primary beckoning': step.action === 'redo' }"
            :disabled="step.action !== 'redo'"
            @click="redo"
          >
            <UiIcon name="redo" />{{ BUTTONS.redo }}
          </button>
        </div>
      </template>

      <template v-else>
        <div class="tutorial-intro">
          <MascotFigure pose="happy" />
          <p role="status">
            これで基本はおしまいです。迷ったら、盤面の下の
            <span class="tutorial-button-name"
              ><UiIcon name="hint" />ヒント</span
            >
            を押してください。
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
