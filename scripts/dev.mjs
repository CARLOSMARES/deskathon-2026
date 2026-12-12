import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { resolve } from "node:path";

const isWindows = process.platform === "win32";

const pythonCandidates = isWindows
  ? ["apps/api/.venv/Scripts/python.exe", ".venv/Scripts/python.exe"]
  : ["apps/api/.venv/bin/python", ".venv/bin/python"];

const python = pythonCandidates
  .map((candidate) => resolve(candidate))
  .find((candidate) => existsSync(candidate));

if (!python) {
  console.error(
    "No se encontró el entorno virtual de Python. Crea apps/api/.venv e instala apps/api/requirements.txt.",
  );
  process.exit(1);
}

const viteBin = resolve("apps/web/node_modules/vite/bin/vite.js");
if (!existsSync(viteBin)) {
  console.error("No se encontró Vite. Ejecuta primero `pnpm install` o `npm install`.");
  process.exit(1);
}

const children = [
  spawn(python, ["apps/api/app.py"], { stdio: "inherit" }),
  spawn(process.execPath, [viteBin], {
    stdio: "inherit",
    cwd: resolve("apps/web"),
  }),
];

function shutdown(signal) {
  for (const child of children) {
    if (!child.killed) {
      child.kill(signal);
    }
  }
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

for (const child of children) {
  child.on("exit", (code) => {
    if (code && code !== 0) {
      shutdown("SIGTERM");
      process.exit(code);
    }
  });
}
