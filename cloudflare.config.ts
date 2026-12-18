import { bindings, defineConfig, triggers } from "cf/config";

// The Worker for each mode (docs/DEPLOY.md). cf (deploy, types, D1),
// @cloudflare/vite-plugin (dev and build) and @cloudflare/vitest-plugin read
// this file.
//
// | mode                    | Worker     | used by                          |
// | ----------------------- | ---------- | -------------------------------- |
// | development, test, none | calc-local | npm run dev:*, the tests, CI     |
// | dev                     | calc-dev   | npm run deploy:dev               |
// | production              | (not yet)  | written when calc ball goes out  |
//
// vite-plugin passes Vite's mode: `vite` is "development" and `vite build`
// is "production" unless --mode says otherwise, so every script names its
// mode. The local one is "development", not kan/game's "local": Vite refuses
// that name (it clashes with the .env.local files). Without --mode, cf takes
// the mode from CLOUDFLARE_ENV (kan/game#23): a value left in the shell must
// not move a script to another Worker. Any other mode throws, so a mistyped
// one cannot build or deploy the local Worker.
//
// A mode inherits nothing from another: each returns the whole Worker, from
// `shared` and its own env.

/**
 * A var typed as `string`, not as its literal: the tests and scripts/dev.mjs
 * pass other values.
 */
const text = (value: string) => bindings.text<string>(value);

/**
 * The daily run that deletes again what a withdrawn ID wrote while it was
 * being deleted (src/worker/accounts.ts): 3:00 in Japan. Keep
 * src/worker/index.ts SWEEP_CRON the same (tests/cloudflare-config.test.ts).
 * It is not imported from there: vite-plugin's Worker cannot load a file the
 * config has loaded (kan/ratatoskr cloudflare.config.ts).
 */
const SWEEP_CRON = "0 18 * * *";

/**
 * The local D1's made-up ID. cf takes a database by ID only, and the local
 * one is stored under it: `cf d1 migrations apply <ID> --local` and the dev
 * server find the same database. It must look like a UUID v4 (kan/game#23).
 * package.json db:migrate:local repeats it.
 */
const LOCAL_DATABASE_ID = "00000000-0000-4000-8000-000000000000";

const shared = {
  compatibilityDate: "2026-12-01",
  // Exports only the entrypoints: the HTTP API and GameService. A path, not
  // kan/game's `import * as entrypoint ... with { type: "cf-worker" }`: that
  // import makes Node load the Worker (cloudflare:workers) wherever this file
  // is read, tests/cloudflare-config.test.ts included.
  entrypoint: "./src/worker/main.ts",
  assets: {
    // Every page is the app (index.html); /api/* always reaches the Worker,
    // navigations included.
    notFoundHandling: "single-page-application" as const,
    runWorkerFirst: ["/api/*"],
  },
  triggers: [triggers.scheduled({ schedule: SWEEP_CRON })],
  observability: { enabled: true },
};

/** The values every mode sets, from kan/game's matching mode. */
function env(options: {
  /** kan/game's Worker of the same mode, reached by the `ID` binding. */
  idWorker: string;
  cookieName: string;
  issuer: string;
  /**
   * JSON array of public JWKs, each with kid. To rotate, follow kan/game
   * docs/ID_DESIGN.md「鍵の管理」 and copy its new list here.
   */
  publicKeys: string;
  /** The screen's origins (comma separated). */
  allowedOrigins: string;
  db: { name: string; id: string };
}) {
  return {
    // The kan-game.app ID platform (kan/game). /api/id/* is passed to it.
    // Its default export is the entrypoint, so none is named.
    ID: bindings.worker({ worker: options.idWorker }),
    ID_COOKIE_NAME: text(options.cookieName),
    ID_ISSUER: text(options.issuer),
    ID_PUBLIC_KEYS: text(options.publicKeys),
    ALLOWED_ORIGINS: text(options.allowedOrigins),
    DB: bindings.d1(options.db),
    ASSETS: bindings.assets(),
  };
}

export default defineConfig(({ mode }) => {
  switch (mode) {
    case undefined:
    case "development":
    case "test":
      return {
        worker: {
          ...shared,
          name: "calc-local",
          env: env({
            idWorker: "kan-game-local",
            cookieName: "__Secure-kgdev_id",
            issuer: "localhost",
            // scripts/dev.mjs passes kan/game's local key and the screen's
            // origins (vite.config.ts devVars).
            publicKeys: "[]",
            allowedOrigins: "",
            db: { name: "calc-local", id: LOCAL_DATABASE_ID },
          }),
        },
      };
    case "dev":
      return {
        worker: {
          ...shared,
          name: "calc-dev",
          // The only way in: no workers.dev, no preview URLs.
          domains: ["calc-dev.kan-game.app"],
          workersDev: false,
          previewUrls: false,
          env: env({
            // Must match kan/game's mode "dev" (its cloudflare.config.ts).
            idWorker: "kan-game-dev",
            cookieName: "__Secure-kgdev_id",
            issuer: "dev.kan-game.app",
            publicKeys:
              '[{"kid":"2026-10-18-2515ed","kty":"EC","crv":"P-256","x":"0KpEL8A2l9DupwZ2uVJVr_ZGy-sRbGJcJg-2Wwi8McU","y":"yMVIO135BT3klr-T0Xtr4cRkdkAvfkwxAMaTzoH5EC4"}]',
            allowedOrigins: "https://calc-dev.kan-game.app",
            // Created with `cf d1 create` (docs/DEPLOY.md).
            db: {
              name: "calc-dev",
              id: "b9944284-e475-4ed2-b7ee-85d2049b87d0",
            },
          }),
        },
      };
    default:
      throw new Error(
        `Unknown mode "${mode}": use --mode development or --mode dev. The production Worker is written when calc ball goes out (DESIGN.md chapter 17).`,
      );
  }
});
