import { describe, expect, it } from "vitest";
import config from "../cloudflare.config.ts";
import packageJson from "../package.json" with { type: "json" };
import { SWEEP_CRON } from "../src/worker/index.ts";

/** The Worker cloudflare.config.ts gives in `mode`. */
function workerOf(mode: string | undefined) {
  return config({ mode, isPreview: false }).worker;
}

/** The ID of the D1 the Worker of `mode` uses. */
function databaseId(mode: string): string | undefined {
  const db = workerOf(mode).env.DB;
  return "id" in db ? db.id : undefined;
}

describe("cloudflare.config.ts", () => {
  it("gives the local Worker for development, test and no mode", () => {
    for (const mode of ["development", "test", undefined]) {
      const worker = workerOf(mode);
      expect(worker.name).toBe("calc-local");
      expect(worker.env.ID).toMatchObject({ worker: "kan-game-local" });
      expect("domains" in worker).toBe(false);
    }
  });

  it("gives the development Worker for dev, on its own host only", () => {
    const worker = workerOf("dev");
    expect(worker.name).toBe("calc-dev");
    expect("domains" in worker && worker.domains).toEqual([
      "calc-dev.kan-game.app",
    ]);
    expect(worker.env.ID).toMatchObject({ worker: "kan-game-dev" });
    expect(worker.env.ALLOWED_ORIGINS).toMatchObject({
      value: "https://calc-dev.kan-game.app",
    });
  });

  it("refuses any other mode, production included for now", () => {
    expect(() => workerOf("production")).toThrow(/Unknown mode/);
    expect(() => workerOf("local")).toThrow(/Unknown mode/);
  });

  it("runs the sweep at the cron the Worker answers", () => {
    for (const mode of ["development", "dev"]) {
      expect(workerOf(mode).triggers).toEqual([
        { type: "scheduled", schedule: SWEEP_CRON },
      ]);
    }
  });

  it("migrates the local D1 that the local Worker uses", () => {
    expect(packageJson.scripts["db:migrate:local"]).toContain(
      `apply ${databaseId("development")} --local`,
    );
  });

  it("migrates and deploys the D1 and Worker of mode dev", () => {
    expect(packageJson.scripts["db:migrate:dev"]).toBe(
      `cf d1 migrations apply ${databaseId("dev")} --mode dev`,
    );
    expect(packageJson.scripts["deploy:dev"]).toContain("--mode dev");
    expect(packageJson.scripts["deploy:dev"]).toContain("--no-provision");
  });
});
