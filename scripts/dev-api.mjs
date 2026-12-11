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

const child = spawn(python, ["apps/api/app.py"], { stdio: "inherit" });

process.on("SIGINT", () => child.kill("SIGINT"));
process.on("SIGTERM", () => child.kill("SIGTERM"));

child.on("exit", (code) => process.exit(code ?? 0));
