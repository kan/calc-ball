import { createApp } from "vue";
import { registerSW } from "virtual:pwa-register";
import App from "./App.vue";
import { startId } from "./ui/auth";
import { browserStorage } from "./ui/browser-storage";
import { startInstallOffer } from "./ui/install";
import { shouldReloadForStaleChunk } from "./ui/stale-chunk";
import "./styles.css";

// Before mounting: the browser's install prompt may come before the screens.
startInstallOffer();
// `?lab`: the prototype of 上級 (src/core/lab/hard-trial.ts).
const isTrial = new URLSearchParams(window.location.search).has("lab");
createApp(App, { isTrial }).mount("#app");
// The kan-game.app ID (src/ui/auth.ts). The board does not wait for it.
startId();

// The service worker (vite.config.ts): offline starts. Registered once the
// page has loaded, so its download does not compete with the first board. A
// new version takes over by itself and loads the page again, but for a trial:
// its board is not saved, and leaving it loads the page anyway.
registerSW(isTrial ? { onNeedReload: () => {} } : {});
// A part of the old version that is gone after a deploy (src/ui/stale-chunk.ts).
window.addEventListener("vite:preloadError", (event) => {
  const storage = browserStorage("sessionStorage");
  if (!storage) return;
  if (!shouldReloadForStaleChunk(storage, navigator.onLine, Date.now())) return;
  event.preventDefault();
  window.location.reload();
});
