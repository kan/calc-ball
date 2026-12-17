<script setup lang="ts">
/** The records on this device, per mode and difficulty (DESIGN.md 15.1). */
import { computed, ref } from "vue";
import { DIFFICULTIES, type Difficulty, MODES, type Mode } from "../core/model";
import { type ResultHistory, recentPlays, summarize } from "../core/results";
import { formatPlayDate, formatSeconds } from "./format";
import { DIFFICULTY_LABELS, MODE_LABELS } from "./labels";

/** How many of the latest plays are listed. */
const RECENT_LIMIT = 20;

const props = defineProps<{
  history: ResultHistory;
  /** The board on screen: the records open at it. */
  difficulty?: Difficulty;
  mode?: Mode;
  /** The attempt on the board, listed as in play rather than unfinished. */
  currentPlayId?: string;
}>();

const difficulty = ref<Difficulty>(props.difficulty ?? "easy");
const mode = ref<Mode>(props.mode ?? "normal");
const filter = computed(() => ({
  difficulty: difficulty.value,
  mode: mode.value,
}));
const summary = computed(() => summarize(props.history, filter.value));
const recent = computed(() =>
  recentPlays(props.history, filter.value, RECENT_LIMIT),
);

function average(value: number | undefined, format: (n: number) => string) {
  return value === undefined ? "—" : format(value);
}
</script>

<template>
  <div class="records">
    <div class="tabs two" role="group" aria-label="モード">
      <button
        v-for="item in MODES"
        :key="item"
        type="button"
        :aria-pressed="item === mode"
        @click="mode = item"
      >
        {{ MODE_LABELS[item] }}
      </button>
    </div>
    <div class="tabs" role="group" aria-label="難易度">
      <button
        v-for="level in DIFFICULTIES"
        :key="level"
        type="button"
        :aria-pressed="level === difficulty"
        @click="difficulty = level"
      >
        {{ DIFFICULTY_LABELS[level] }}
      </button>
    </div>

    <dl class="stats">
      <div>
        <dt>プレイ</dt>
        <dd>{{ summary.plays }}</dd>
      </div>
      <div>
        <dt>クリア</dt>
        <dd>{{ summary.clears }}</dd>
      </div>
      <div>
        <dt>最短時間</dt>
        <dd>
          {{ average(summary.fastest?.elapsedSeconds, formatSeconds) }}
        </dd>
      </div>
      <div>
        <dt>平均時間</dt>
        <dd>{{ average(summary.averageSeconds, formatSeconds) }}</dd>
      </div>
      <div>
        <dt>平均ヒント</dt>
        <dd>{{ average(summary.averageHints, (n) => n.toFixed(1)) }}</dd>
      </div>
    </dl>
    <p v-if="mode === 'provisional'" class="note">
      最短時間には、答えを見たクリアを含めません。
    </p>

    <h3>最近のプレイ</h3>
    <p v-if="recent.length === 0" class="note">まだプレイしていません。</p>
    <ol v-else class="recent">
      <li v-for="play in recent" :key="play.playId">
        <span class="when">{{ formatPlayDate(play.startedAt) }}</span>
        <template v-if="play.status === 'completed'">
          <strong>{{ formatSeconds(play.elapsedSeconds) }}</strong>
          <span class="soft">ヒント {{ play.hintsUsed }}</span>
          <span v-if="play.revealed" class="soft">答えを見た</span>
        </template>
        <span v-else class="soft">
          {{ play.playId === currentPlayId ? "プレイ中" : "未完了" }}
        </span>
      </li>
    </ol>
  </div>
</template>
