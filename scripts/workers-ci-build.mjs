/**
 * Cloudflare Workers Builds runs `npx wrangler deploy`, which calls
 * `opennextjs-cloudflare deploy` without building first. When WORKERS_CI is set,
 * run the OpenNext build after `npm ci` so `.open-next/` exists before deploy.
 */
import { execSync } from "node:child_process";

if (!process.env.WORKERS_CI) {
  process.exit(0);
}

console.log("[workers-ci] WORKERS_CI detected — running opennextjs-cloudflare build...");
execSync("npx opennextjs-cloudflare build", { stdio: "inherit" });
