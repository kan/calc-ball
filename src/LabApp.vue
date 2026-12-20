<script setup lang="ts">
/**
 * 試作: 長い問題 (issue #8), opened as `?lab`. Two ways to give a board more
 * sets, to try on a phone: 重なり (piles) and 補充 (a queue). Not the game:
 * no records, no saving, no READY; the target is always shown.
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { isNumberBubble } from "./core/model";
import {
  type LongOptions,
  MAX_OPEN,
  fitsOptions,
  pileCount,
} from "./core/lab/long-generator";
import BubbleBoard from "./ui/BubbleBoard.vue";
import FormulaBar from "./ui/FormulaBar.vue";
import StuckNotice from "./ui/StuckNotice.vue";
import UiIcon from "./ui/UiIcon.vue";
import { formatSeconds } from "./ui/format";
import { bubbleName, bubbleText } from "./ui/labels";
import { ballStyle, numberColors } from "./ui/number-colors";
import { useLongPlay } from "./ui/use-long-play";
import { useSettings } from "./ui/use-settings";

const settings = useSettings();
const play = useLongPlay(settings);
const { puzzle, formula, cleared } = play;

const SET_CHOICES = [12, 18, 24, 36] as const;
const LAYER_CHOICES = [2, 3] as const;
const CAPACITY_CHOICES = [18, 24, 36] as const;
/** How many of the queue are shown; 0 shows all. */
const PREVIEW_CHOICES = [3, 6, 0] as const;

const draft = ref<LongOptions>({
  kind: "stack",
  sets: 24,
  layers: 3,
  capacity: 24,
});
const preview = ref<number>(6);
const seedInput = ref("");
const optionsOpen = ref(true);

const draftFits = computed(() => fitsOptions(draft.value));
const draftNote = computed(() => {
  const { kind, sets, layers, capacity } = draft.value;
  if (!draftFits.value) {
    return kind === "stack"
      ? `${sets} 組・${sets * 3} 個は ${layers} 層の山 ${MAX_OPEN} 個に収まりません`
      : `盤面のバブルは全体（${sets * 3} 個）より少なくしてください`;
  }
  if (kind === "stack") {
    return `山 ${pileCount(sets, layers)} 個（最大 ${layers} 層）に ${sets * 3} 個を積みます。選べるのは山の上だけです`;
  }
  return `盤面に ${capacity} 個、控えに ${sets * 3 - capacity} 個。1 組消すと控えから 3 個出ます`;
});

const title = computed(() => {
  const options = play.game.value?.options;
  if (!options) return "試作";
  const kind = options.kind === "stack" ? "重なり" : "補充";
  return `試作: ${kind} ${options.sets}組`;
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

// --- the queue (補充) --------------------------------------------------------

const colors = computed(() => numberColors(puzzle.value?.numbers ?? []));

const queueShown = computed(() => {
  const ahead =
    preview.value === 0
      ? play.queue.value
      : play.queue.value.slice(0, preview.value);
  return ahead.map((id) => {
    const p = puzzle.value!;
    const color = isNumberBubble(p, id)
      ? colors.value.get(p.numbers[id])
      : undefined;
    return {
      id,
      text: bubbleText(p, id),
      name: bubbleName(p, id),
      style: color && ballStyle(color),
    };
  });
});

const queueLabel = computed(() =>
  queueShown.value.map((item) => item.name).join("、"),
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
        <section
          v-if="play.game.value?.long.layout.kind === 'refill'"
          class="lab-queue"
          :aria-label="`控え。残り ${play.queue.value.length} 個。次は ${queueLabel}`"
        >
          <span class="lab-queue-count"
            >控え {{ play.queue.value.length }}</span
          >
          <ol class="lab-queue-list">
            <li
              v-for="item in queueShown"
              :key="item.id"
              :class="['lab-chip', { operator: !item.style }]"
            >
              <span class="face" :style="item.style">{{ item.text }}</span>
            </li>
          </ol>
        </section>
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
            :piles="play.piles.value"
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
          <legend>方式</legend>
          <label class="radio">
            <input v-model="draft.kind" type="radio" value="stack" />
            重なり（上のバブルが消えるまで、下は選べない）
          </label>
          <label class="radio">
            <input v-model="draft.kind" type="radio" value="refill" />
            補充（消すと控えから順に出る）
          </label>
        </fieldset>

        <fieldset>
          <legend>組数</legend>
          <div class="lab-row">
            <label v-for="sets in SET_CHOICES" :key="sets" class="radio">
              <input v-model="draft.sets" type="radio" :value="sets" />
              {{ sets }} 組
            </label>
          </div>
        </fieldset>

        <fieldset v-if="draft.kind === 'stack'">
          <legend>重なりの深さ</legend>
          <div class="lab-row">
            <label v-for="layers in LAYER_CHOICES" :key="layers" class="radio">
              <input v-model="draft.layers" type="radio" :value="layers" />
              {{ layers }} 層まで
            </label>
          </div>
        </fieldset>

        <template v-else>
          <fieldset>
            <legend>盤面に出すバブル</legend>
            <div class="lab-row">
              <label
                v-for="capacity in CAPACITY_CHOICES"
                :key="capacity"
                class="radio"
              >
                <input
                  v-model="draft.capacity"
                  type="radio"
                  :value="capacity"
                />
                {{ capacity }} 個
              </label>
            </div>
          </fieldset>
          <fieldset>
            <legend>控えの見せ方</legend>
            <div class="lab-row">
              <label
                v-for="count in PREVIEW_CHOICES"
                :key="count"
                class="radio"
              >
                <input v-model="preview" type="radio" :value="count" />
                {{ count === 0 ? "すべて" : `次の ${count} 個` }}
              </label>
            </div>
          </fieldset>
        </template>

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
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 32px;
}

.lab-queue-count {
  flex-shrink: 0;
  font-size: var(--text-caption);
  font-weight: 700;
}

.lab-queue-list {
  display: flex;
  gap: 4px;
  margin: 0;
  padding: 0;
  overflow-x: auto;
  list-style: none;
}

.lab-chip {
  --size: 28px;
  flex-shrink: 0;
  width: var(--size);
  height: var(--size);
}

/* The next three come out together. */
.lab-chip:nth-child(3n):not(:last-child) {
  margin-right: 6px;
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
