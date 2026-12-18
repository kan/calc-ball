import { readonly, ref, type Ref } from "vue";

/**
 * The kan-game.app ID of this device: the one place the screens get it from
 * (kan/game docs/ID_DESIGN.md), after NYORO-RIN's src/ui/auth.ts. Every
 * visitor gets an ID automatically from POST /api/id/session, which this
 * origin passes on to the ID platform (src/worker/index.ts). The ID itself
 * lives in an HttpOnly cookie that goes with every /api request, so the
 * screens never send a token; they only need to know which ID it is.
 *
 * For now nothing uses the ID: the records, the name and the ranking come
 * with #3, together with the copy of the ID kept on the device
 * (DATA_CONTRACT.md「ローカル保存」) and apiFetch.
 */

export type IdStatus =
  /** Asking the ID platform. */
  | "loading"
  /** The ID platform confirmed `id`. */
  | "ready"
  /** No connection. */
  | "offline"
  /** The platform refused (rate limit, outage). It is asked again later. */
  | "unavailable";

export interface KanGameId {
  /** The ID, or null until the platform confirms one. */
  readonly id: Readonly<Ref<string | null>>;
  /** The kan-game.app name, possibly chosen in another game. */
  readonly name: Readonly<Ref<string | null>>;
  readonly status: Readonly<Ref<IdStatus>>;
}

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

const id = ref<string | null>(null);
const name = ref<string | null>(null);
const status = ref<IdStatus>("loading");
let started = false;
let pending: Promise<void> | undefined;

function accept(body: unknown): boolean {
  const value = body as { id?: unknown; name?: unknown } | null;
  if (typeof value?.id !== "string" || !UUID.test(value.id)) return false;
  id.value = value.id;
  name.value = typeof value.name === "string" ? value.name : null;
  status.value = "ready";
  return true;
}

function postSession(): Promise<Response> {
  return fetch("/api/id/session", { method: "POST" });
}

async function askSession(): Promise<void> {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    status.value = "offline";
    return;
  }
  status.value = "loading";
  try {
    let response = await postSession();
    // A withdrawn ID: that answer cleared its cookie, and asking again issues
    // a new ID (kan/game src/session.ts).
    if (response.status === 410) {
      id.value = null;
      name.value = null;
      response = await postSession();
    }
    if (response.ok && accept(await response.json())) return;
    status.value = "unavailable";
  } catch {
    status.value = "offline";
  }
}

/** Asks the ID platform for this device's ID, once at a time. */
export function refreshId(): Promise<void> {
  pending ??= askSession().finally(() => {
    pending = undefined;
  });
  return pending;
}

/** How often a device asks again while its ID is not confirmed. */
const UNCONFIRMED_RETRY_MS = 30_000;

/**
 * Starts the ID once per page: the platform's answer, again whenever the
 * connection comes back, and every half minute for as long as the platform
 * has not confirmed an ID. The game never waits for it: it is played the
 * same without an ID and offline.
 */
export function startId(): void {
  if (started) return;
  started = true;
  window.addEventListener("online", () => void refreshId());
  window.setInterval(() => {
    if (status.value !== "ready" && status.value !== "loading") {
      void refreshId();
    }
  }, UNCONFIRMED_RETRY_MS);
  void refreshId();
}

export function useId(): KanGameId {
  return { id: readonly(id), name: readonly(name), status: readonly(status) };
}
