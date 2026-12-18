import { describe, expect, it } from "vitest";
import { ORIGIN, call, workerEnv } from "./worker-env";

describe("the Worker's HTTP API", () => {
  it("passes /api/id/* to the ID platform unchanged", async () => {
    let received: Request | undefined;
    const env = workerEnv({
      ID: {
        fetch: async (request: Request) => {
          received = request;
          return new Response('{"id":"x"}', { status: 201 });
        },
      },
    });

    const response = await call(env, "/api/id/session", {
      method: "POST",
      headers: { Origin: ORIGIN, "CF-Connecting-IP": "192.0.2.1" },
    });

    expect(response.status).toBe(201);
    expect(await response.text()).toBe('{"id":"x"}');
    expect(received?.method).toBe("POST");
    expect(new URL(received!.url).pathname).toBe("/api/id/session");
    // The platform counts requests by this header and checks Origin itself.
    expect(received?.headers.get("CF-Connecting-IP")).toBe("192.0.2.1");
    expect(received?.headers.get("Origin")).toBe(ORIGIN);
  });

  it("answers 503 when the ID platform cannot be reached", async () => {
    const response = await call(workerEnv(), "/api/id/session", {
      method: "POST",
    });
    expect(response.status).toBe(503);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.json()).toEqual({ error: "service_unavailable" });
  });

  it("answers 404 for an API that does not exist", async () => {
    const response = await call(workerEnv(), "/api/plays");
    expect(response.status).toBe(404);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.json()).toEqual({ error: "not_found" });
  });

  it("leaves any other path to the screen", async () => {
    const response = await call(workerEnv(), "/");
    expect(await response.text()).toBe("screen");
  });
});
