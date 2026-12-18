import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { cloudflare } from "@cloudflare/vite-plugin";
import vue from "@vitejs/plugin-vue";
import { bindings } from "cf/config";
import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";
import {
  SERVER_PACKAGES,
  SERVICE_WORKER_PACKAGES,
  licensesPlugin,
} from "./scripts/licenses-plugin.ts";

/** package.json's version and the commit, as NYORO-RIN does (`0.0.0+a44dd3f`). */
function appVersion(): string {
  const { version } = JSON.parse(readFileSync("package.json", "utf8")) as {
    version: string;
  };
  try {
    const commit = execFileSync("git", ["rev-parse", "--short", "HEAD"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
    return `${version}+${commit}`;
  } catch {
    return version;
  }
}

/**
 * The vars scripts/dev.mjs passes to the Worker under `vite`, as JSON in
 * CALC_DEV_VARS (kan/game docs/GAME_GUIDE.md「ローカルの開発」).
 */
function devBindings() {
  const vars = JSON.parse(process.env.CALC_DEV_VARS ?? "{}") as Record<
    string,
    string
  >;
  return Object.fromEntries(
    Object.entries(vars).map(([name, value]) => [name, bindings.text(value)]),
  );
}

export default defineConfig(({ command }) => ({
  plugins: [
    vue(),
    // The Worker (src/worker/) is built and served together with the screen.
    // Its settings are cloudflare.config.ts, picked by Vite's mode
    // (docs/DEPLOY.md).
    cloudflare({
      inspectorPort: Number(process.env.CALC_INSPECTOR_PORT) || undefined,
      // Also called by `vite build`: the local values must not reach a
      // deployed Worker.
      config:
        command === "serve"
          ? (config) => ({
              ...config,
              worker: {
                ...config.worker,
                env: { ...config.worker.env, ...devBindings() },
              },
            })
          : undefined,
    }),
    // licenses.json for the menu's about page.
    licensesPlugin({
      serviceWorker: SERVICE_WORKER_PACKAGES,
      server: SERVER_PACKAGES,
    }),
    // An installable app with a service worker, so it opens offline too
    // (DESIGN.md 15.1). The settings are NYORO-RIN's. The screen's build
    // only: in the Worker's it would emit its files into the Worker's output
    // (kan/vegtab#135).
    ...VitePWA({
      registerType: "autoUpdate",
      // The manifest's icons are left to the globs below.
      includeManifestIcons: false,
      // Registered from src/main.ts, once the page has loaded.
      injectRegister: false,
      manifest: {
        name: "calc ball",
        short_name: "calc ball",
        description: "漂う数字と演算子のバブルから式を作り、全部消すパズル",
        lang: "ja",
        // The page colour (src/styles.css --color-page).
        theme_color: "#e3f1f7",
        background_color: "#e3f1f7",
        display: "standalone",
        start_url: "/",
        scope: "/",
        icons: [
          { src: "/pwa-192.png", sizes: "192x192", type: "image/png" },
          { src: "/pwa-512.png", sizes: "512x512", type: "image/png" },
          {
            src: "/pwa-maskable-512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
      },
      workbox: {
        // licenses.json, so the about page lists them offline too. Named
        // alone, so no other JSON joins the precache by accident.
        globPatterns: ["**/*.{js,css,html,svg,png,woff2}", "licenses.json"],
        // The system fetches the manifest's icons when the app is added.
        globIgnores: [
          "pwa-192.png",
          "pwa-512.png",
          "pwa-maskable-512.png",
          "apple-touch-icon.png",
        ],
        // Every page is the app; the API to come is never answered from the
        // cache.
        navigateFallback: "/index.html",
        navigateFallbackDenylist: [/^\/api\//],
        // A new version takes over at once (registerType "autoUpdate" then
        // reloads the page).
        skipWaiting: true,
        clientsClaim: true,
      },
    }).map((plugin) => ({
      ...plugin,
      applyToEnvironment: (environment: { name: string }) =>
        environment.name === "client",
    })),
  ],
  define: {
    __APP_VERSION__: JSON.stringify(appVersion()),
  },
  environments: {
    client: {
      build: {
        // The same browsers as the sister games: iOS Safari before 16.4 is
        // still common. The screen's alone: the Worker keeps the plugin's
        // target.
        target: ["es2020", "edge88", "firefox78", "chrome87", "safari14"],
      },
    },
  },
  worker: {
    // The puzzle generator runs in a module worker (src/ui/puzzle-worker.ts).
    format: "es",
  },
  server: {
    // Vite admits *.localhost by itself; roji's domain can be another one.
    allowedHosts: process.env.ROJI_HOST ? [process.env.ROJI_HOST] : undefined,
  },
}));
