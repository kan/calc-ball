<script setup lang="ts">
/**
 * The menu: everything that is not playing the board lives here, so the play
 * screen stays the board and a few buttons (DESIGN.md chapter 9).
 */
import { nextTick, ref } from "vue";
import { type PuzzleChoice } from "../core/choice";
import { CURRENT_GENERATOR_VERSION, setCountOf } from "../core/generator";
import { DIFFICULTIES, MODES, type Puzzle } from "../core/model";
import { type PlayBoard } from "../core/play";
import { type ResultHistory } from "../core/results";
import { type SeedCode, parseSeedCode } from "../core/seed-code";
import { MOTION_LEVELS, type Settings } from "../core/settings";
import AboutPanel from "./AboutPanel.vue";
import InstallSteps from "./InstallSteps.vue";
import OtherGamesBar from "./OtherGamesBar.vue";
import RecordsPanel from "./RecordsPanel.vue";
import UiIcon from "./UiIcon.vue";
import { installOffer, promptInstall } from "./install";
import {
  DIFFICULTY_CHOICE_LABELS,
  DIFFICULTY_LABELS,
  MODE_LABELS,
  MODE_NOTES,
  MOTION_LABELS,
} from "./labels";
import { useModalDialog } from "./modal-dialog";

export type MenuPage =
  | "top"
  | "new"
  | "records"
  | "seed"
  | "settings"
  | "help"
  | "install"
  | "about";

const PAGE_TITLES: Readonly<Record<MenuPage, string>> = {
  top: "メニュー",
  new: "難易度とモード",
  records: "成績",
  seed: "シード",
  settings: "設定",
  help: "遊び方",
  install: "ホーム画面に追加",
  about: "このゲームについて",
};

const sizeNote = DIFFICULTIES.map((level) => {
  const sets = setCountOf(CURRENT_GENERATOR_VERSION, level);
  return `${DIFFICULTY_LABELS[level]} ${sets * 3} 個`;
}).join("、");

const props = defineProps<{
  open: boolean;
  /** The page the menu opens at. */
  initialPage: MenuPage;
  puzzle?: Puzzle;
  board: PlayBoard;
  seedCode: string;
  /** What the next puzzle is made as. */
  choice: PuzzleChoice;
  history: ResultHistory;
  currentPlayId?: string;
}>();

const settings = defineModel<Settings>("settings", { required: true });

const emit = defineEmits<{
  close: [];
  newPuzzle: [choice: PuzzleChoice];
  loadSeed: [code: SeedCode];
  tutorial: [];
}>();

const page = ref<MenuPage>("top");
/** Picked on the page, and taken up only by its start button. */
const draft = ref<PuzzleChoice>(props.choice);
const seedInput = ref("");
const seedError = ref("");
const copied = ref("");

const dialog = ref<HTMLDialogElement>();
const { onCancel, onDialogClick } = useModalDialog(
  dialog,
  () => props.open,
  () => emit("close"),
  () => {
    page.value = props.initialPage;
    draft.value = props.choice;
    seedInput.value = "";
    seedError.value = "";
    copied.value = "";
  },
);

function update(change: Partial<Settings>): void {
  settings.value = { ...settings.value, ...change };
}

function isChecked(event: Event): boolean {
  return (event.target as HTMLInputElement).checked;
}

/** The browser's install prompt, or the steps on iPhone and iPad. */
function install(): void {
  if (installOffer.value === "steps") {
    page.value = "install";
    return;
  }
  void promptInstall();
  // The button goes with the prompt: keep the focus inside the menu.
  void nextTick(() =>
    dialog.value?.querySelector<HTMLElement>(".menu-list button")?.focus(),
  );
}

function submitSeed(): void {
  const code = parseSeedCode(seedInput.value);
  if (code) emit("loadSeed", code);
  else
    seedError.value = "シードコードの形が違います（例: CALC:c1:easy:abc123）";
}

async function copySeed(): Promise<void> {
  try {
    await navigator.clipboard.writeText(props.seedCode);
    copied.value = "コピーしました";
  } catch {
    copied.value = "コピーできませんでした。コードを選択してコピーしてください";
  }
}
</script>

<template>
  <dialog
    ref="dialog"
    class="menu-dialog"
    aria-labelledby="menu-title"
    @cancel="onCancel"
    @click="onDialogClick"
  >
    <div class="dialog-card">
      <header class="dialog-header">
        <button
          v-if="page !== 'top'"
          type="button"
          class="text-button"
          @click="page = 'top'"
        >
          ‹ 戻る
        </button>
        <h2 id="menu-title">{{ PAGE_TITLES[page] }}</h2>
        <button
          type="button"
          class="icon-button plain"
          aria-label="メニューを閉じる"
          title="閉じる"
          @click="emit('close')"
        >
          <UiIcon name="close" />
        </button>
      </header>

      <template v-if="page === 'top'">
        <nav class="menu-list" aria-label="メニュー">
          <button type="button" @click="page = 'new'">
            <UiIcon name="difficulty" />難易度とモード
          </button>
          <button type="button" @click="page = 'records'">
            <UiIcon name="records" />成績
          </button>
          <button type="button" @click="page = 'settings'">
            <UiIcon name="settings" />設定
          </button>
          <button type="button" @click="page = 'help'">
            <UiIcon name="help" />遊び方
          </button>
          <button type="button" @click="page = 'seed'">
            <UiIcon name="seed" />シード
          </button>
          <button v-if="installOffer" type="button" @click="install">
            <UiIcon name="install" />ホーム画面に追加
          </button>
          <button type="button" @click="page = 'about'">
            <UiIcon name="about" />このゲームについて
          </button>
        </nav>
        <!-- Shown only where the play screen is too short for it at its foot
             (styles.css). -->
        <OtherGamesBar place="menu" />
      </template>

      <section v-else-if="page === 'new'" class="menu-page">
        <h3 id="choice-difficulty">難易度</h3>
        <div class="tabs four" role="group" aria-labelledby="choice-difficulty">
          <button
            v-for="(label, value) in DIFFICULTY_CHOICE_LABELS"
            :key="value"
            type="button"
            :aria-pressed="value === draft.difficulty"
            @click="draft = { ...draft, difficulty: value }"
          >
            {{ label }}
          </button>
        </div>
        <p class="note">
          バブルは{{
            sizeNote
          }}です。上級は、決め手になる組が少なく、読み違えやすい盤面です。
        </p>
        <h3 id="choice-mode">モード</h3>
        <div class="choice-list" role="group" aria-labelledby="choice-mode">
          <button
            v-for="value in MODES"
            :key="value"
            type="button"
            :aria-pressed="value === draft.mode"
            @click="draft = { ...draft, mode: value }"
          >
            <span
              >{{ MODE_LABELS[value] }}<small>{{ MODE_NOTES[value] }}</small>
            </span>
          </button>
        </div>
        <button type="button" class="primary" @click="emit('newPuzzle', draft)">
          <UiIcon name="next" />新しい問題を始める
        </button>
      </section>

      <section v-else-if="page === 'records'" class="menu-page">
        <RecordsPanel
          :history="history"
          :difficulty="puzzle?.difficulty"
          :mode="board.mode"
          :current-play-id="currentPlayId"
        />
      </section>

      <section v-else-if="page === 'seed'" class="menu-page">
        <h3>この問題のシード</h3>
        <div class="seed-row">
          <code class="seed-code">{{ seedCode }}</code>
          <button
            type="button"
            class="icon-button"
            aria-label="シードをコピー"
            title="コピー"
            @click="copySeed"
          >
            <UiIcon name="copy" />
          </button>
        </div>
        <p class="note" role="status">{{ copied }}</p>
        <h3>シードから始める</h3>
        <form class="seed-form" @submit.prevent="submitSeed">
          <input
            v-model="seedInput"
            type="text"
            inputmode="url"
            autocomplete="off"
            autocapitalize="off"
            spellcheck="false"
            aria-label="シードコード"
            placeholder="CALC:c1:easy:..."
          />
          <button type="submit">始める</button>
        </form>
        <p v-if="seedError" class="error" role="alert">{{ seedError }}</p>
      </section>

      <section v-else-if="page === 'settings'" class="menu-page">
        <fieldset class="setting-group">
          <legend>バブルの動き</legend>
          <label v-for="level in MOTION_LEVELS" :key="level" class="radio">
            <input
              type="radio"
              name="motion"
              :checked="settings.motion === level"
              @change="update({ motion: level })"
            />
            <span
              >{{ MOTION_LABELS[level]
              }}<template v-if="level > 0">（×{{ level }}）</template></span
            >
          </label>
        </fieldset>
        <label class="toggle">
          <input
            type="checkbox"
            :checked="settings.sound"
            @change="update({ sound: isChecked($event) })"
          />
          <span>音</span>
        </label>
        <label class="toggle">
          <input
            type="checkbox"
            :checked="settings.haptics"
            @change="update({ haptics: isChecked($event) })"
          />
          <span>振動<small>対応している端末だけで振動します</small></span>
        </label>
      </section>

      <section v-else-if="page === 'install'" class="menu-page">
        <InstallSteps />
      </section>

      <section v-else-if="page === 'about'" class="menu-page">
        <AboutPanel />
      </section>

      <section v-else class="menu-page help">
        <button type="button" class="primary" @click="emit('tutorial')">
          <UiIcon name="help" />操作しながら覚える
        </button>
        <ul>
          <li>
            数字 2 つと演算子 1 つを選びます。答えが目標の数になると、3
            つとも消えます。選ぶ順番は自由です。
          </li>
          <li>引き算と割り算は、いつも大きい数から計算します。</li>
          <li>全部のバブルを消すとクリアです。</li>
          <li>
            盤面に触れている間は、バブルが止まります。離す前に指をずらすと、選ばずに済みます。
          </li>
          <li>選んだバブルは、もう一度押すと外せます。</li>
          <li>
            組み合わせを間違えると、途中で消せなくなります。元に戻す操作は、何度使っても減点されません。
          </li>
          <li>
            仮の答えモードでは、最初に作った式の答えが仮の目標になります。残っている「÷」の個数と大きい数が、答えを推理する手がかりです。
          </li>
          <li>
            時間は READY の OK
            から数えます。一時停止中、メニューを開いている間、ほかのアプリやタブへ切り替えている間は止まります。
          </li>
        </ul>
      </section>
    </div>
  </dialog>
</template>
