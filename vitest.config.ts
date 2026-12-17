import { defineConfig } from "vitest/config";

// Apart from vite.config.ts: the tests need none of the screen's plugins.
// The Worker's tests become a second project with the Worker (AGENTS.md
// 「テスト」).
export default defineConfig({
  test: {
    // Generator tests build many boards; CI machines are slower than a laptop.
    testTimeout: 30000,
    environment: "node",
    include: ["tests/**/*.test.ts"],
  },
});
