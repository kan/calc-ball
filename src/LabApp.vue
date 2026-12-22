<script setup lang="ts">
/**
 * 試作: 長い問題 (issue #8), opened as `?lab`. More sets on a board, to try
 * on a phone: a queue refills it, and the next three show pale behind the
 * bubbles. Not the game: no records, no saving, no READY; the target is
 * always shown.
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { type LongOptions, fitsOptions } from "./core/lab/long-generator";
import BubbleBoard from "./ui/BubbleBoard.vue";
import FormulaBar from "./ui/FormulaBar.vue";
import StuckNotice from "./ui/StuckNotice.vue";
import UiIcon from "./ui/UiIcon.vue";
import { formatSeconds } from "./ui/format";
import { bubbleName, bubbleText } from "./ui/labels";
import { useLongPlay } from "./ui/use-long-play";
import { useSettings } from "./ui/use-settings";

const settings = useSettings();
const play = useLongPlay(settings);
const { puzzle, formula, cleared } = play;

const SET_CHOICES = [12, 18, 24, 36] as const;
const CAPACITY_CHOICES = [18, 24, 36] as const;

const draft = ref<LongOptions>({ sets: 24, capacity: 24 });
const seedInput = ref("");
const optionsOpen = ref(true);

const draftFits = computed(() => fitsOptions(draft.value));
const draftNote = computed(() => {
  const { sets, capacity } = draft.value;
  if (!draftFits.value) {
    return `盤面のバブルは全体（${sets * 3} 個）より少なくしてください`;
  }
  return `盤面に ${capacity} 個、控えに ${sets * 3 - capacity} 個。1 組消すと、背景に薄く見えている 3 個が手前に出ます`;
});

const title = computed(() => {
  const options = play.game.value?.options;
  return options ? `試作: ${options.sets}組` : "試作";
});

function start(): void {
  if (!draftFits.value) return;
  play.begin({ ...draft.value }, seedInput.value.trim());
  seedInput.value = "";
  optionsOpen.value = false;
}

function openOptions(): void {
  play.pause();
  if (play.game.value) {
    draft.value = { ...play.game.value.options };
  }
  optionsOpen.value = true;
}

function closeOptions(): void {
  if (!play.game.value) return;
  optionsOpen.value = false;
  play.resume();
}

const active = computed(
  () => !optionsOpen.value && !!puzzle.value && play.running.value,
);

/** The next three are only seen on the board, so a reader gets them here. */
const comingNames = computed(() =>
  play.coming.value.map((id) => bubbleName(puzzle.value!, id)).join("、"),
);

// --- the clear card ----------------------------------------------------------

const clearShown = ref(false);
let clearTimer: ReturnType<typeof setTimeout> | undefined;
watch(cleared, (now) => {
  clearTimeout(clearTimer);
  clearShown.value = false;
  if (now) clearTimer = setTimeout(() => (clearShown.value = true), 650);
});

// --- the hint ----------------------------------------------------------------

const hintText = computed(() => {
  const hint = play.hint.value;
  const p = puzzle.value;
  if (!hint || !p) return "";
  if (hint.kind === "move") {
    const [large, operator, small] = hint.move.map((id) => bubbleText(p, id));
    return `${large} ${operator} ${small} を消しても、まだ全部消せます`;
  }
  if (hint.kind === "back") {
    return `この盤面からは全部消せません。${hint.count} 組戻すと全部消せます`;
  }
  return "読み切れませんでした（探索の上限）";
});

// --- the page ----------------------------------------------------------------

function onVisibilityChange(): void {
  if (document.visibilityState === "hidden") play.pause();
  else if (!optionsOpen.value) play.resume();
}

function leave(): void {
  window.location.href = window.location.pathname;
}

onMounted(() => {
  document.addEventListener("visibilitychange", onVisibilityChange);
});

onBeforeUnmount(() => {
  document.removeEventListener("visibilitychange", onVisibilityChange);
  clearTimeout(clearTimer);
});
</script>

<template>
  <div class="app-shell lab">
    <header class="top-bar" :inert="optionsOpen">
      <button type="button" class="chip-button" @click="openOptions">
        <UiIcon name="settings" />{{ title }}
      </button>
      <span class="status-text">
        <template v-if="play.game.value">
          シード {{ play.game.value.long.puzzle.seed }}
        </template>
      </span>
      <div class="top-actions">
        <span v-if="puzzle" class="timer" aria-label="経過時間">
          {{ formatSeconds(play.elapsedSeconds.value) }}
        </span>
        <button
          type="button"
          class="icon-button plain"
          aria-label="本編に戻る"
          title="本編に戻る"
          @click="leave"
        >
          <UiIcon name="close" />
        </button>
      </div>
    </header>

    <main class="play-area" :inert="optionsOpen">
      <template v-if="puzzle">
        <FormulaBar
          :bubbles="puzzle"
          :remaining="play.remaining.value"
          :selection="formula.selection.value"
          :judged="formula.judged.value"
          :target="puzzle.target"
          :provisional="false"
          :disabled="!active"
          @choose="formula.choose"
        />
        <p class="lab-queue">
          控え {{ play.queue.value.length }} 個
          <span v-if="comingNames" class="visually-hidden"
            >次は {{ comingNames }}</span
          >
        </p>
        <StuckNotice
          v-if="play.stuck.value && active && !play.hint.value"
          :target="puzzle.target"
          :provisional="false"
          @undo="play.undo()"
          @restart="play.restart"
        />
        <section
          v-if="play.hint.value"
          class="hint-panel"
          role="status"
          aria-labelledby="lab-hint-title"
        >
          <div class="hint-head">
            <h2 id="lab-hint-title">ヒント</h2>
            <button
              type="button"
              class="icon-button plain"
              aria-label="ヒントを閉じる"
              @click="play.closeHint"
            >
              <UiIcon name="close" />
            </button>
          </div>
          <p>{{ hintText }}</p>
          <button
            v-if="play.hint.value.kind === 'back'"
            type="button"
            class="primary"
            @click="play.undo((play.hint.value as { count: number }).count)"
          >
            {{ play.hint.value.count }} 組戻す
          </button>
        </section>
        <div class="board-frame">
          <BubbleBoard
            :key="play.round.value"
            :bubbles="puzzle"
            :remaining="play.open.value"
            :selection="formula.selection.value"
            :focus="play.focus.value"
            :motion="settings.motion"
            :active="active"
            :counts="play.counts.value"
            :waiting="play.coming.value"
            label="バブルの盤面"
            @choose="formula.choose"
          />
          <p v-if="formula.notice.value" class="board-toast" role="status">
            {{ formula.notice.value }}
          </p>
          <section v-if="clearShown" class="clear-card lab-clear" role="status">
            <h2>全消し！</h2>
            <p>{{ title }}・{{ formatSeconds(play.elapsedSeconds.value) }}</p>
            <p>
              戻した回数 {{ play.undoCount.value }}・ヒント
              {{ play.hintsUsed.value }} 回
            </p>
            <button type="button" class="primary" @click="openOptions">
              次の問題
            </button>
          </section>
        </div>
      </template>
    </main>

    <footer class="controls" :inert="optionsOpen">
      <button
        type="button"
        class="hint-button"
        :disabled="!active || cleared"
        @click="play.requestHint"
      >
        <UiIcon name="hint" />ヒント
      </button>
      <button
        type="button"
        :disabled="!active || play.moves.value.length === 0"
        @click="play.undo()"
      >
        <UiIcon name="undo" />戻す
      </button>
      <button
        type="button"
        :disabled="!active || play.redoStack.value.length === 0"
        @click="play.redo"
      >
        <UiIcon name="redo" />やり直す
      </button>
      <button
        type="button"
        :disabled="!active || play.moves.value.length === 0 || cleared"
        @click="play.restart"
      >
        <UiIcon name="reset" />最初から
      </button>
      <button type="button" @click="openOptions">
        <UiIcon name="next" />次へ
      </button>
    </footer>

    <div v-if="optionsOpen" class="ready-overlay">
      <section
        class="ready-card lab-options"
        role="dialog"
        aria-modal="true"
        aria-labelledby="lab-title"
      >
        <h2 id="lab-title">試作: 長い問題</h2>
        <p class="note">
          issue #8 の検証用です。記録と保存はしません。目標は常に見えます。
        </p>

        <fieldset>
          <legend>組数</legend>
          <div class="lab-row">
            <label v-for="sets in SET_CHOICES" :key="sets" class="radio">
              <input v-model="draft.sets" type="radio" :value="sets" />
              {{ sets }} 組
            </label>
          </div>
        </fieldset>

        <fieldset>
          <legend>盤面に出すバブル</legend>
          <div class="lab-row">
            <label
              v-for="capacity in CAPACITY_CHOICES"
              :key="capacity"
              class="radio"
            >
              <input v-model="draft.capacity" type="radio" :value="capacity" />
              {{ capacity }} 個
            </label>
          </div>
        </fieldset>

        <p class="note" :class="{ 'lab-error': !draftFits }">{{ draftNote }}</p>

        <label class="lab-seed">
          シード（空欄なら新しい問題）
          <input v-model="seedInput" type="text" autocomplete="off" />
        </label>

        <div class="ready-actions">
          <button
            type="button"
            class="primary"
            :disabled="!draftFits"
            @click="start"
          >
            始める
          </button>
          <button v-if="play.game.value" type="button" @click="closeOptions">
            続ける
          </button>
          <button v-else type="button" @click="leave">本編に戻る</button>
        </div>
      </section>
    </div>
  </div>
</template>

<style scoped>
.lab-queue {
  margin: 0;
  font-size: var(--text-caption);
  font-weight: 700;
}

.lab-options {
  display: grid;
  justify-items: stretch;
  gap: 12px;
  width: min(100%, 380px);
  max-height: calc(100dvh - 32px);
  overflow-y: auto;
  text-align: left;
}

.lab-options h2 {
  margin: 0;
  font-size: 1.25rem;
}

.lab-options .ready-actions {
  justify-self: center;
}

.lab-options .note {
  margin: 0;
}

.lab-options fieldset {
  margin: 0;
  padding: 0;
  border: 0;
}

.lab-options legend {
  margin-bottom: 4px;
  font-weight: 700;
}

.lab-row {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 14px;
}

.lab-error {
  color: var(--color-danger, #b00020);
}

.lab-seed {
  display: grid;
  gap: 4px;
  font-size: var(--text-small);
}

.lab-clear {
  display: grid;
  gap: 6px;
  justify-items: center;
}
</style>
