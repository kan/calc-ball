<script setup lang="ts">
/**
 * The play screen: the board takes the space, with the target and the
 * formula above it and the hint and the moves below it (DESIGN.md chapter 9).
 * Everything else is in the menu (src/ui/MenuDialog.vue).
 */
import {
  computed,
  defineAsyncComponent,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  watch,
} from "vue";
import { type DifficultyChoice, pickDifficulty } from "./core/choice";
import { boardShapeOf, hidesTarget } from "./core/generator";
import { REFILL_SIZE } from "./core/model";
import { scoreOf } from "./core/score";
import { type SeedCode } from "./core/seed-code";
import { rememberTutorial, shouldShowTutorial } from "./core/tutorial";
import BubbleBoard from "./ui/BubbleBoard.vue";
import ClearCard from "./ui/ClearCard.vue";
import FormulaBar from "./ui/FormulaBar.vue";
import HintPanel from "./ui/HintPanel.vue";
import MascotFigure from "./ui/MascotFigure.vue";
import MenuDialog, { type MenuPage } from "./ui/MenuDialog.vue";
import OtherGamesBar from "./ui/OtherGamesBar.vue";
import QueueDialog from "./ui/QueueDialog.vue";
import StuckNotice from "./ui/StuckNotice.vue";
import UiIcon from "./ui/UiIcon.vue";
import { browserStorage } from "./ui/browser-storage";
import { formatSeconds } from "./ui/format";
import { DIFFICULTY_LABELS } from "./ui/labels";
import { usePlay } from "./ui/use-play";
import { useChoice, useSettings } from "./ui/use-settings";

const TutorialDialog = defineAsyncComponent({
  loader: () => import("./ui/TutorialDialog.vue"),
  // Unloaded (offline, or an old page after a deploy): the game goes on
  // without it. Not marked seen, so it comes again.
  onError: (_error, _retry, fail) => {
    fail();
    if (panel.value === "tutorial") closePanel();
  },
});

const settings = useSettings();
const choice = useChoice();
const play = usePlay(settings);
const { puzzle, board, formula, loading, cleared, playable } = play;

/** The dialog open over the board, if any; one at a time. */
const panel = ref<"menu" | "tutorial" | "queue">();
const menuPage = ref<MenuPage>("top");
/** Whether the tutorial opened by itself, on the device's first visit. */
const tutorialFirstVisit = ref(false);
const readyButton = ref<HTMLButtonElement>();
const playArea = ref<HTMLElement>();

const boardTitle = computed(() =>
  puzzle.value ? DIFFICULTY_LABELS[puzzle.value.difficulty] : "",
);

const hiddenShape = computed(() => {
  if (!puzzle.value || play.target.value !== undefined) return undefined;
  const { generatorVersion, difficulty } = puzzle.value;
  return boardShapeOf(generatorVersion, difficulty);
});

/** Where the target lies, while it is still to be worked out. */
const hiddenTargets = computed(() => hiddenShape.value?.targets);

/** While the target is still to be worked out, the bubbles keep still. */
const motion = computed(() =>
  play.target.value === undefined ? 0 : settings.value.motion,
);

// --- the clear card ---------------------------------------------------------

/** The last bubbles burst before the card covers the board. */
const CLEAR_DELAY_MS = 650;
const clearShown = ref(false);
let clearTimer: ReturnType<typeof setTimeout> | undefined;
watch(cleared, (now) => {
  clearTimeout(clearTimer);
  clearShown.value = false;
  if (now) {
    clearTimer = setTimeout(() => (clearShown.value = true), CLEAR_DELAY_MS);
  }
});

// --- the confirmation -------------------------------------------------------

interface Confirmation {
  readonly title: string;
  readonly text: string;
  readonly action: string;
  readonly run: () => void;
}
const confirmDialog = ref<HTMLDialogElement>();
const confirmation = ref<Confirmation>();

/** Asks first when sets have been taken off; otherwise acts at once. */
function confirmLeaving(ask: Confirmation): void {
  if (!play.started.value || cleared.value) {
    ask.run();
    return;
  }
  holdClock();
  confirmation.value = ask;
  void nextTick(() => confirmDialog.value?.showModal());
}

function confirm(): void {
  const run = confirmation.value?.run;
  confirmDialog.value?.close();
  run?.();
}

/** Closed by 続ける, Esc or confirm(). */
function onConfirmClosed(): void {
  confirmation.value = undefined;
  releaseClock();
}

// --- the clock --------------------------------------------------------------

/** READY covers the board, so the time off the clock is not time to think. */
const readyShown = computed(
  () =>
    play.waiting.value &&
    panel.value === undefined &&
    confirmation.value === undefined,
);

// OK takes the focus once it can be pressed.
watch([readyShown, loading], async ([shown, making]) => {
  if (!shown || making) return;
  await nextTick();
  readyButton.value?.focus();
});

// What had the focus is gone (READY's OK) or disabled: from the play area the
// next Tab reaches the board. From nowhere it could leave the page, which
// pauses the game.
watch(playable, async (on) => {
  if (!on) return;
  await nextTick();
  if (document.activeElement === document.body) {
    playArea.value?.focus({ preventScroll: true });
  }
});

/**
 * Whether closing the menu or the confirmation runs the clock again: only
 * when it ran before they opened and the page stayed in front.
 */
let resumeOnClose = false;

function holdClock(): void {
  if (!play.running.value) return;
  resumeOnClose = true;
  play.pause();
}

function releaseClock(): void {
  const resume = resumeOnClose;
  resumeOnClose = false;
  if (resume && document.visibilityState === "visible" && document.hasFocus()) {
    play.start();
  }
}

/** Another tab or app came in front: back to READY (DESIGN.md 15.4). */
function suspend(): void {
  resumeOnClose = false;
  play.pause();
  // The queue is part of the board: READY covers it as well.
  if (panel.value === "queue") panel.value = undefined;
}

function onVisibilityChange(): void {
  if (document.visibilityState === "hidden") suspend();
}

/** The clock runs on: the queue is there to be read (DESIGN.md 9.5). */
function openQueue(): void {
  panel.value = "queue";
}

/** A dialog over the board stops the clock while it is open. */
function openMenu(page: MenuPage = "top"): void {
  holdClock();
  menuPage.value = page;
  panel.value = "menu";
}

function closePanel(): void {
  panel.value = undefined;
  releaseClock();
}

// --- puzzles ----------------------------------------------------------------

/** Starts another board; what is on this one would be lost, so it asks. */
function requestStart(start: () => Promise<void>): void {
  // The menu gives way to the confirmation, with the clock still held.
  panel.value = undefined;
  confirmLeaving({
    title: "この問題をやめますか？",
    text: "ここまで消した分は残りません。",
    action: "やめて始める",
    run: () => {
      resumeOnClose = false;
      void start();
    },
  });
}

function startChosen(): Promise<void> {
  return play.startNew(pickDifficulty(choice.value, { next: Math.random }));
}

/** Calling the start off at the confirmation leaves the choice as it was. */
function requestNew(next: DifficultyChoice): void {
  requestStart(() => {
    choice.value = next;
    return startChosen();
  });
}

function loadSeed(code: SeedCode): void {
  requestStart(() => play.begin(code));
}

function requestRestart(): void {
  confirmLeaving({
    title: "最初からにしますか？",
    text: "消したバブルをすべて戻します。時間はそのまま続きます。",
    action: "最初から",
    // The clock was held for the dialog, and runs on once it closes.
    run: play.restart,
  });
}

// --- the page ---------------------------------------------------------------

function onKeydown(event: KeyboardEvent): void {
  // Esc in a dialog closes the dialog only.
  if (event.key !== "Escape" || !playable.value || panel.value) return;
  if (play.openHint.value) play.closeHint();
  else formula.clear();
}

/** Closed in any way, the tutorial does not come by itself again. */
function closeTutorial(): void {
  const storage = browserStorage();
  if (storage) rememberTutorial(storage);
  tutorialFirstVisit.value = false;
  closePanel();
}

onMounted(() => {
  window.addEventListener("keydown", onKeydown);
  window.addEventListener("blur", suspend);
  window.addEventListener("pagehide", suspend);
  document.addEventListener("visibilitychange", onVisibilityChange);
  if (!play.restore()) void startChosen();
  // Before READY, which waits while a panel is open.
  const storage = browserStorage();
  if (!storage || shouldShowTutorial(storage)) {
    tutorialFirstVisit.value = true;
    panel.value = "tutorial";
  }
});

onBeforeUnmount(() => {
  window.removeEventListener("keydown", onKeydown);
  window.removeEventListener("blur", suspend);
  window.removeEventListener("pagehide", suspend);
  document.removeEventListener("visibilitychange", onVisibilityChange);
  clearTimeout(clearTimer);
});
</script>

<template>
  <div class="app-shell">
    <!-- READY is modal: what it covers takes no focus or clicks. -->
    <header class="top-bar" :inert="readyShown">
      <button
        v-if="boardTitle"
        type="button"
        class="chip-button"
        :aria-label="`${boardTitle}。難易度を選ぶ`"
        aria-haspopup="dialog"
        @click="openMenu('new')"
      >
        <UiIcon name="difficulty" />{{ boardTitle }}
      </button>
      <span class="status-text" role="status">
        {{ loading ? "問題を作っています…" : play.failure.value }}
      </span>
      <div class="top-actions">
        <span v-if="puzzle" class="timer" aria-label="経過時間">
          {{ formatSeconds(play.elapsedSeconds.value) }}
        </span>
        <button
          type="button"
          class="icon-button plain"
          aria-label="一時停止"
          title="一時停止"
          :disabled="!play.running.value"
          @click="play.pause"
        >
          <UiIcon name="pause" />
        </button>
        <button
          type="button"
          class="icon-button plain"
          aria-label="メニューを開く"
          title="メニュー"
          aria-haspopup="dialog"
          @click="openMenu()"
        >
          <UiIcon name="menu" />
        </button>
      </div>
    </header>

    <!-- READY also hides it: the bubbles are not to be read off the clock. -->
    <main
      ref="playArea"
      class="play-area"
      tabindex="-1"
      :class="{ covered: play.waiting.value }"
      :inert="readyShown"
    >
      <template v-if="puzzle">
        <FormulaBar
          :bubbles="puzzle"
          :remaining="play.remaining.value"
          :queue="play.queue.value"
          :selection="formula.selection.value"
          :judged="formula.judged.value"
          :target="play.target.value"
          :targets="hiddenTargets"
          :provisional="play.targetHidden.value"
          :disabled="!playable"
          @choose="formula.choose"
          @open-queue="openQueue"
        />
        <StuckNotice
          v-if="play.stuck.value && playable && !play.openHint.value"
          :target="play.target.value!"
          :provisional="play.targetHidden.value"
          :queued="play.queue.value.length > 0"
          @undo="play.undo"
          @undo-mistake="play.undoMistake"
          @restart="play.targetHidden.value ? play.restart() : requestRestart()"
          @reveal="play.reveal"
        />
        <div class="board-frame">
          <BubbleBoard
            :key="play.attempt.value?.playId"
            :bubbles="puzzle"
            :remaining="play.open.value"
            :queue="play.queue.value"
            :selection="formula.selection.value"
            :focus="play.focus.value"
            :motion="motion"
            :active="playable && panel === undefined"
            label="バブルの盤面"
            @choose="formula.choose"
          />
          <p v-if="formula.notice.value" class="board-toast" role="status">
            {{ formula.notice.value }}
          </p>
          <ClearCard
            v-if="clearShown && play.attempt.value"
            :title="boardTitle"
            :target="puzzle.target"
            :provisional="hidesTarget(puzzle)"
            :revealed="board.revealed"
            :elapsed-seconds="play.elapsedSeconds.value"
            :hints-used="play.attempt.value.hintsUsed"
            :undo-count="play.attempt.value.undoCount"
            :miss-count="play.attempt.value.missCount"
            :score="
              scoreOf({
                ...play.attempt.value,
                elapsedSeconds: play.elapsedSeconds.value,
              })
            "
            :busy="loading"
            @next="startChosen"
            @choose="openMenu('new')"
          />
        </div>
        <HintPanel
          v-if="play.openHint.value"
          :open="play.openHint.value"
          :target="play.target.value"
          @next="play.requestHint"
          @close="play.closeHint"
        />
      </template>
    </main>

    <footer class="controls" :inert="readyShown">
      <button
        type="button"
        class="hint-button"
        :disabled="!playable"
        @click="play.requestHint"
      >
        <UiIcon name="hint" />ヒント
      </button>
      <button type="button" :disabled="!play.canUndo.value" @click="play.undo">
        <UiIcon name="undo" />戻す
      </button>
      <button type="button" :disabled="!play.canRedo.value" @click="play.redo">
        <UiIcon name="redo" />やり直す
      </button>
      <button
        type="button"
        :disabled="!play.canUndo.value"
        @click="requestRestart"
      >
        <UiIcon name="reset" />最初から
      </button>
      <button
        type="button"
        :disabled="loading"
        @click="requestStart(startChosen)"
      >
        <UiIcon name="next" />次へ
      </button>
    </footer>
    <OtherGamesBar place="footer" :inert="readyShown" />

    <div v-if="readyShown" class="ready-overlay">
      <section
        class="ready-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="ready-title"
      >
        <MascotFigure />
        <h2 id="ready-title">READY?</h2>
        <p class="note">
          <template v-if="loading">問題を作っています…</template>
          <template v-else-if="play.elapsedSeconds.value > 0">
            一時停止中（{{ formatSeconds(play.elapsedSeconds.value) }}）
          </template>
          <template v-else>{{ boardTitle }}</template>
        </p>
        <p v-if="!loading && hiddenTargets" class="note">
          目標は {{ hiddenTargets.min }}〜{{
            hiddenTargets.max
          }}
          のどれかで、隠れています。最初に作った式の答えが、仮の目標になります。{{
            hiddenShape?.clue === "sums"
              ? "足すと同じ答えになる組の多さが手がかりです。"
              : "「÷」の個数と、目標の 2〜4 倍になる数の多さが手がかりです。"
          }}
        </p>
        <p
          v-if="!loading && !play.started.value && puzzle?.refill"
          class="note"
        >
          全部で {{ play.remaining.value.length }} 個。盤面に出るのは
          {{ puzzle.refill.capacity }} 個で、1 組消すごとに次の
          {{ REFILL_SIZE }} 個が出てきます。次に出るものは薄く見えます。
        </p>
        <div class="ready-actions">
          <button
            ref="readyButton"
            type="button"
            class="primary"
            :disabled="loading"
            @click="play.start"
          >
            OK
          </button>
          <button type="button" @click="openMenu()">
            <UiIcon name="menu" />メニュー
          </button>
        </div>
      </section>
    </div>

    <MenuDialog
      v-model:settings="settings"
      :open="panel === 'menu'"
      :initial-page="menuPage"
      :puzzle="puzzle"
      :seed-code="play.seedCode.value"
      :choice="choice"
      :history="play.history.value"
      :current-play-id="play.attempt.value?.playId"
      @close="closePanel"
      @new-puzzle="requestNew"
      @load-seed="loadSeed"
      @tutorial="panel = 'tutorial'"
    />

    <QueueDialog
      v-if="panel === 'queue' && puzzle"
      :bubbles="puzzle"
      :queue="play.queue.value"
      @close="closePanel"
    />

    <!-- Loaded and built only when opened: most visits never open it. -->
    <TutorialDialog
      v-if="panel === 'tutorial'"
      :first-visit="tutorialFirstVisit"
      :settings="settings"
      @close="closeTutorial"
    />

    <dialog
      v-if="confirmation"
      ref="confirmDialog"
      class="confirm-dialog"
      aria-labelledby="confirm-title"
      @close="onConfirmClosed"
    >
      <div class="dialog-card">
        <h2 id="confirm-title">{{ confirmation.title }}</h2>
        <p>{{ confirmation.text }}</p>
        <div class="dialog-actions">
          <button type="button" @click="confirmDialog?.close()">続ける</button>
          <button type="button" class="primary" @click="confirm">
            {{ confirmation.action }}
          </button>
        </div>
      </div>
    </dialog>
  </div>
</template>
