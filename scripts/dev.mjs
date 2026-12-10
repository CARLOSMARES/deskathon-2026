import { spawn } from "node:child_process";

const children = [
  spawn(".venv/bin/python", ["apps/api/app.py"], { stdio: "inherit" }),
  spawn("pnpm", ["--filter", "@deskathon/web", "dev"], { stdio: "inherit" }),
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

