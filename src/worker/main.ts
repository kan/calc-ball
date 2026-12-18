/**
 * The Worker's entry (cloudflare.config.ts `entrypoint`). workerd takes every
 * named export of this module as an entrypoint, so it exports only the
 * entrypoints: the HTTP API and the daily run (index.ts, which also exports
 * helpers such as SWEEP_CRON) and GameService.
 */
export { default } from "./index";
export { GameService } from "./game-service";
