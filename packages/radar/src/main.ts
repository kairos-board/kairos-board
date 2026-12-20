// Punto de entrada del workflow: node --experimental-strip-types packages/radar/src/main.ts
import { runCve } from "./cve.ts";

const secret = process.env["RADAR_SECRET"];
const apiBase = process.env["RADAR_API_BASE"] ?? "https://kairos-board.pages.dev/api/v1";
if (!secret) {
  console.log("radar: falta RADAR_SECRET");
  process.exitCode = 1;
} else {
  process.exitCode = await runCve({ fetch, now: () => new Date(), apiBase, secret, log: (s) => console.log(s) });
}
