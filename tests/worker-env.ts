/**
 * Helpers for the Worker under test. The tests run in the Workers runtime
 * (vitest.config.ts): `env.DB` is an in-memory D1 with every migration
 * applied (tests/apply-migrations.ts), and each test file gets its own.
 */
import { env } from "cloudflare:workers";
import worker from "../src/worker/index";

export const ORIGIN = "https://calc-dev.kan-game.app";

/** The test D1. */
export const DB: D1Database = env.DB;

/** The env of the Worker; `overrides` replaces any part. */
export function workerEnv(
  overrides: Partial<Record<keyof Env, unknown>> = {},
): Env {
  return {
    DB,
    ALLOWED_ORIGINS: ORIGIN,
    ID_COOKIE_NAME: "__Secure-kgdev_id",
    ID_ISSUER: "localhost",
    ID_PUBLIC_KEYS: "[]",
    ID: {
      fetch: async () => {
        throw new Error("no ID platform in this test");
      },
    },
    ASSETS: { fetch: async () => new Response("screen") },
    ...overrides,
  } as unknown as Env;
}

/** Sends a request to the Worker. */
export function call(
  env: Env,
  path: string,
  init: RequestInit = {},
): Promise<Response> {
  return worker.fetch(
    new Request(`${ORIGIN}${path}`, init) as Parameters<typeof worker.fetch>[0],
    env,
  );
}
