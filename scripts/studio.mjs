import { execFileSync, spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";

const [task, ...args] = process.argv.slice(2);
const commands = {
  dev: ["next", "dev", "--hostname", "127.0.0.1"],
  start: ["next", "start", "--hostname", "127.0.0.1"],
  build: ["next", "build", "--webpack"],
  test: ["vitest"],
  lint: ["eslint", "."],
  typecheck: ["typescript", "--noEmit", "--incremental", "false"],
  "build:cf": ["@opennextjs/cloudflare", "build"],
  preview: ["@opennextjs/cloudflare", "preview"],
};
if (!Object.hasOwn(commands, task)) throw new Error("Unknown studio command");

// Webpack and Vite can interpret a literal # in a Windows path as a URL fragment.
// Each process owns its alias so parallel tests cannot unmap a running dev server.
function workingDirectory(root) {
  if (process.platform !== "win32" || !root.includes("#")) return root;
  if (basename(root).includes("#")) throw new Error("Use a project folder name without #.");
  const subst = join(process.env.SystemRoot, "System32", "subst.exe");
  for (const letter of "ZYXWVUTSRQPONMLKJIHGFED") {
    const drive = letter + ":";
    if (existsSync(drive + "\\")) continue;
    try {
      execFileSync(subst, [drive, dirname(root)], { stdio: "pipe" });
    } catch {
      continue;
    }
    process.once("exit", () => {
      try {
        execFileSync(subst, [drive, "/D"], { stdio: "pipe" });
      } catch {
        console.warn("Could not release the temporary studio drive", drive);
      }
    });
    return join(drive + "\\", basename(root));
  }
  throw new Error("No temporary drive available. Use a checkout path without #.");
}

const cwd = workingDirectory(process.cwd());
const [pkg, ...defaults] = commands[task];
const run = (options) => new Promise((done, reject) => {
  const dir = join(cwd, "node_modules", pkg);
  const { bin } = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
  const entry = typeof bin === "string" ? bin : bin[pkg === "typescript" ? "tsc" : pkg === "@opennextjs/cloudflare" ? "opennextjs-cloudflare" : pkg];
  const child = spawn(process.execPath, [...(task === "test" ? ["--preserve-symlinks-main", "--preserve-symlinks"] : []), resolve(dir, entry), ...options], {
    cwd, stdio: "inherit", env: { ...process.env, PWD: cwd, INIT_CWD: cwd, STUDIO_LOOPBACK: task === "start" ? "1" : "0" },
  });
  const stop = () => child.kill("SIGTERM");
  process.once("SIGTERM", stop);
  process.once("SIGINT", stop);
  child.once("error", reject);
  child.once("close", (code) => {
    process.off("SIGTERM", stop);
    process.off("SIGINT", stop);
    done(code ?? 1);
  });
});

if (task === "preview") process.exitCode = await run(["build"]);
if (!process.exitCode) process.exitCode = await run([...defaults, ...args]);
