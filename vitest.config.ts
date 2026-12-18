import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

/** The Worker's tests, which run in the Workers runtime (workerd). */
const WORKER_TESTS = ["tests/worker-*.test.ts"];

// Apart from vite.config.ts: the tests need none of the screen's plugins.
// Two projects (AGENTS.md「テスト」): the core and the screen in Node, the
// Worker in workerd.
export default defineConfig(async () => {
  const migrations = await readD1Migrations("./migrations");
  return {
    test: {
      // Generator tests build many boards; CI machines are slower than a
      // laptop.
      testTimeout: 30000,
      projects: [
        {
          extends: true,
          test: {
            name: "node",
            environment: "node",
            include: ["tests/**/*.test.ts"],
            exclude: WORKER_TESTS,
          },
        },
        {
          extends: true,
          plugins: [
            cloudflareTest({
              // cloudflare.config.ts in mode "test": the local Worker, whose
              // D1 the plugin keeps in memory, never a remote database.
              config: "./cloudflare.config.ts",
              miniflare: { bindings: { TEST_MIGRATIONS: migrations } },
            }),
          ],
          test: {
            name: "worker",
            include: WORKER_TESTS,
            setupFiles: ["./tests/apply-migrations.ts"],
          },
        },
      ],
    },
  };
});
