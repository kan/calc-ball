import { exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { ACCOUNT_TABLES } from "../src/worker/accounts";
import type { GameService } from "../src/worker/game-service";
import worker, { SWEEP_CRON } from "../src/worker/index";
import { DB, workerEnv } from "./worker-env";

/**
 * The real entrypoint, as the ID platform's GAME_CALC binding reaches it.
 * cloudflare.config.ts names the entrypoint by path, so the generated types
 * do not know its exports.
 */
const gameService = exports.GameService as unknown as Service<GameService>;

/** How many times deleted_accounts records the ID. */
async function deletions(id: string): Promise<number> {
  const row = await DB.prepare(
    "SELECT COUNT(*) AS n FROM deleted_accounts WHERE account_id = ?",
  )
    .bind(id)
    .first<{ n: number }>();
  return row?.n ?? 0;
}

describe("withdrawal", () => {
  it("runs in the Workers runtime", () => {
    expect(navigator.userAgent).toBe("Cloudflare-Workers");
  });

  it("records the ID as deleted through the real entrypoint", async () => {
    const id = crypto.randomUUID();
    await gameService.deleteAccount(id);
    expect(await deletions(id)).toBe(1);
  });

  it("gives the same result when called again", async () => {
    const id = crypto.randomUUID();
    await gameService.deleteAccount(id);
    await gameService.deleteAccount(id);
    expect(await deletions(id)).toBe(1);
  });

  it("refuses a call without an ID", async () => {
    const failure = await gameService.deleteAccount("").then(
      () => undefined,
      (error: unknown) => error,
    );
    expect(String(failure)).toContain("invalid id");
  });

  it("lists every table that holds an account's records", async () => {
    // The record of the withdrawal itself stays.
    const kept = ["deleted_accounts"];
    const { results } = await DB.prepare(
      `SELECT m.name AS name FROM sqlite_master AS m
       WHERE m.type = 'table'
         AND EXISTS (
           SELECT 1 FROM pragma_table_info(m.name) WHERE name = 'account_id'
         )
       ORDER BY m.name`,
    ).all<{ name: string }>();
    const withAccount = results
      .map((row) => row.name)
      .filter((name) => !kept.includes(name));
    expect(withAccount).toEqual([...ACCOUNT_TABLES].sort());
    // Every exception still exists, so the list does not go stale.
    for (const name of kept) {
      expect(results.map((row) => row.name)).toContain(name);
    }
  });

  it("runs the daily sweep without failing", async () => {
    await worker.scheduled(
      { cron: SWEEP_CRON } as ScheduledController,
      workerEnv(),
    );
  });
});
