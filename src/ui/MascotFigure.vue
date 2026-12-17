<script setup lang="ts">
/**
 * PLACEHOLDER for the mascot (DESIGN.md 9.3, docs/ART_REQUEST.md): a plain
 * dashed circle with the operator and 「仮」, until the drawings arrive in
 * src/assets/mascot/. The drawings replace this template; `pose` already says
 * which one each screen wants. Must be gone before the release (AGENTS.md
 * 「画像素材」).
 */
import { type Operator } from "../core/model";

withDefaults(
  defineProps<{
    operator?: Operator;
    pose?: "basic" | "happy" | "think" | "stuck";
  }>(),
  { operator: "+", pose: "basic" },
);
</script>

<template>
  <svg
    class="mascot"
    :data-pose="pose"
    viewBox="0 0 128 128"
    aria-hidden="true"
    focusable="false"
  >
    <circle
      cx="64"
      cy="64"
      r="46"
      fill="#ffe9c9"
      stroke="#5a2a0c"
      stroke-width="4"
      stroke-dasharray="9 7"
    />
    <path
      fill="none"
      stroke="#5a2a0c"
      stroke-width="10"
      stroke-linecap="round"
      :d="
        {
          '+': 'M64 44v40M44 64h40',
          '−': 'M44 64h40',
          '×': 'M50 50l28 28M78 50l-28 28',
          '÷': 'M44 64h40M64 46v0M64 82v0',
        }[operator]
      "
    />
    <text x="64" y="104" text-anchor="middle" font-size="13" fill="#5a2a0c">
      仮
    </text>
  </svg>
</template>
