/**
 * The HTTP API (DATA_CONTRACT.md「API（段階 2）」) and the daily run. Only
 * /api/* reaches the Worker (cloudflare.config.ts runWorkerFirst); anything
 * else is the screen, served from the static assets.
 *
 * For now the API is the ID platform alone. The records and the ranking
 * come with #3.
 */
import { sweepDeletedAccounts } from "./accounts";

/** The daily run, which must match cloudflare.config.ts's trigger. */
export const SWEEP_CRON = "0 18 * * *";

/**
 * A JSON answer. Never stored by a cache on the way: the answers depend on
 * the device's ID cookie, which a cache key does not see.
 */
function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

function logError(event: string, error: unknown): void {
  console.error(
    JSON.stringify({
      event,
      message: error instanceof Error ? error.message : String(error),
    }),
  );
}

export default {
  async fetch(request, env): Promise<Response> {
    const { pathname } = new URL(request.url);
    // The ID API, served as if from this origin (kan/game docs/ID_DESIGN.md
    // 「HTTP の API」). The request goes on unchanged: the platform limits
    // requests by CF-Connecting-IP and checks Origin itself.
    if (pathname.startsWith("/api/id/")) {
      try {
        return await env.ID.fetch(request);
      } catch (error) {
        logError("id_proxy_failure", error);
        return json({ error: "service_unavailable" }, 503);
      }
    }
    if (pathname.startsWith("/api/")) return json({ error: "not_found" }, 404);
    // Not reached when deployed (runWorkerFirst is /api/* alone), but kept
    // for a request the asset router hands over anyway.
    return env.ASSETS.fetch(request);
  },

  async scheduled(controller, env): Promise<void> {
    if (controller.cron === SWEEP_CRON) await sweepDeletedAccounts(env.DB);
  },
} satisfies ExportedHandler<Env>;
