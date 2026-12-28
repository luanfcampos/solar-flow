/**
 * Runs the API and the worker in one service, for hosts that offer a single
 * free process. The worker waits for the API: starting both together on a
 * fraction of a CPU doubles the time until the first response. If either
 * stops, both stop, so the host restarts the pair.
 */

import { spawn } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";

const health = `http://127.0.0.1:${process.env.PORT ?? 3333}/v1/health`;
const children = [];
let stopping = false;

function stop(code) {
  if (stopping) return;
  stopping = true;
  process.exitCode = code;
  for (const child of children) child.kill("SIGTERM");
}

function start(entry) {
  const child = spawn(process.execPath, [entry], { stdio: "inherit" });
  child.on("error", () => stop(1));
  child.on("exit", () => stop(1));
  children.push(child);
}

process.on("SIGTERM", () => stop(0));
process.on("SIGINT", () => stop(0));

start("apps/api/dist/main.js");
while (!stopping) {
  const ready = await fetch(health).then((res) => res.ok, () => false);
  if (ready) break;
  await sleep(500);
}
if (!stopping) start("apps/worker/dist/main.js");
