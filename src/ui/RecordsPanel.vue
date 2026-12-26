<script setup lang="ts">
/** The records on this device, per difficulty (DESIGN.md 15.1). */
import { computed, ref } from "vue";
import { DIFFICULTIES, type Difficulty } from "../core/model";
import { type ResultHistory, recentPlays, summarize } from "../core/results";
import { scoreOf } from "../core/score";
import { formatPlayDate, formatScore, formatSeconds } from "./format";
import { DIFFICULTY_LABELS } from "./labels";

/** How many of the latest plays are listed. */
const RECENT_LIMIT = 20;

const props = defineProps<{
  history: ResultHistory;
  /** The board on screen: the records open at it. */
  difficulty?: Difficulty;
  /** The attempt on the board, listed as in play rather than unfinished. */
  currentPlayId?: string;
}>();

const difficulty = ref<Difficulty>(props.difficulty ?? "easy");
const summary = computed(() => summarize(props.history, difficulty.value));
const recent = computed(() =>
  recentPlays(props.history, difficulty.value, RECENT_LIMIT),
);

function average(value: number | undefined, format: (n: number) => string) {
  return value === undefined ? "—" : format(value);
}
</script>

<template>
  <div class="records">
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
        <dt>最高スコア</dt>
        <dd>{{ formatScore(summary.bestScore) }}</dd>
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

    <h3>最近のプレイ</h3>
    <p v-if="recent.length === 0" class="note">まだプレイしていません。</p>
    <ol v-else class="recent">
      <li v-for="play in recent" :key="play.playId">
        <span class="when">{{ formatPlayDate(play.startedAt) }}</span>
        <template v-if="play.status === 'completed'">
          <strong>{{ formatSeconds(play.elapsedSeconds) }}</strong>
          <span v-if="scoreOf(play) !== undefined">
            {{ formatScore(scoreOf(play)) }} 点
          </span>
          <span class="soft">ヒント {{ play.hintsUsed }}</span>
          <span v-if="play.missCount !== undefined" class="soft">
            ミス {{ play.missCount }}
          </span>
          <span v-if="play.revealed" class="soft">答えを見た</span>
        </template>
        <span v-else class="soft">
          {{ play.playId === currentPlayId ? "プレイ中" : "未完了" }}
        </span>
      </li>
    </ol>
  </div>
</template>
