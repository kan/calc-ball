// Starts the local development server (AGENTS.md 「ローカルの開発サーバー」).
//
// The game runs on the device alone for now (DESIGN.md 15.1), so this starts
// only vite. The kan-game.app ID platform joins here together with the Worker
// (DESIGN.md 15.2), as in NYORO-RIN's scripts/dev.mjs.
//
// Under `roji run`, vite listens on the port roji chose. Without roji the
// screen keeps 5173 and fails if that is taken.
import { spawn } from "node:child_process";

const port = (process.env.ROJI_URL && process.env.PORT) || "5173";
const child = spawn("vite", ["--port", port, "--strictPort"], {
  stdio: "inherit",
  // npm puts .cmd shims on the PATH on Windows; those need a shell.
  shell: process.platform === "win32",
});
child.once("error", (error) => {
  console.error(error);
  process.exitCode = 1;
});
child.once("exit", (code) => {
  process.exitCode = code ?? 0;
});
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => child.kill(signal));
}
