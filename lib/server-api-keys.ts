import { randomUUID } from "node:crypto";
import { readFile, rename, unlink, writeFile } from "fs/promises";
import path from "path";

export type ServerProvider = "openai" | "anthropic" | "gemini" | "xai" | "nvidia" | "deepseek" | "kimi";

const PROVIDERS: ServerProvider[] = ["openai", "anthropic", "gemini", "xai", "nvidia", "deepseek", "kimi"];

export function isProvider(value: unknown): value is ServerProvider {
  return typeof value === "string" && PROVIDERS.includes(value as ServerProvider);
}

const ENV_MAP: Record<ServerProvider, string> = {
  openai: "OPENAI_API_KEY",
  anthropic: "ANTHROPIC_API_KEY",
  gemini: "GEMINI_API_KEY",
  xai: "XAI_API_KEY",
  nvidia: "NVIDIA_API_KEY",
  deepseek: "DEEPSEEK_API_KEY",
  kimi: "MOONSHOT_API_KEY",
};

const ENV_TO_PROVIDER: Record<string, ServerProvider> = {
  OPENAI_API_KEY: "openai",
  ANTHROPIC_API_KEY: "anthropic",
  GEMINI_API_KEY: "gemini",
  XAI_API_KEY: "xai",
  NVIDIA_API_KEY: "nvidia",
  DEEPSEEK_API_KEY: "deepseek",
  MOONSHOT_API_KEY: "kimi",
};

const KEYS_FILE = "api-keys.local.md";

let fileCache: Partial<Record<ServerProvider, string>> | null = null;
let fileCacheTime = 0;
const CACHE_MS = 3000;

export function parseApiKeysFile(content: string): Partial<Record<ServerProvider, string>> {
  const keys: Partial<Record<ServerProvider, string>> = {};
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const match = trimmed.match(/^([A-Z_]+)\s*=\s*(.+)$/);
    if (!match) continue;
    const provider = ENV_TO_PROVIDER[match[1]];
    if (!provider) continue;
    const value = match[2].trim().replace(/^["']|["']$/g, "");
    if (value) keys[provider] = value;
  }
  return keys;
}

export function keysFromEnv(): Partial<Record<ServerProvider, string>> {
  const keys: Partial<Record<ServerProvider, string>> = {};
  for (const provider of PROVIDERS) {
    const value = process.env[ENV_MAP[provider]]?.trim();
    if (value) keys[provider] = value;
  }
  return keys;
}

function keysFilePath() {
  return path.join(process.cwd(), KEYS_FILE);
}

export async function loadApiKeysFromFile(force = false): Promise<Partial<Record<ServerProvider, string>>> {
  const now = Date.now();
  if (!force && fileCache && now - fileCacheTime < CACHE_MS) return fileCache;
  try {
    const content = await readFile(keysFilePath(), "utf-8");
    fileCache = parseApiKeysFile(content);
  } catch {
    fileCache = {};
  }
  fileCacheTime = now;
  return fileCache;
}

export async function getResolvedApiKey(provider: ServerProvider, passed?: string): Promise<string> {
  if (!isProvider(provider)) return "";
  if (typeof passed === "string" && passed.trim()) return passed.trim();
  const file = await loadApiKeysFromFile();
  if (file[provider]?.trim()) return file[provider]!.trim();
  return process.env[ENV_MAP[provider]]?.trim() || "";
}

export async function getAllResolvedKeys(): Promise<Partial<Record<ServerProvider, string>>> {
  const file = await loadApiKeysFromFile();
  const env = keysFromEnv();
  return { ...env, ...file };
}

export function serializeApiKeysFile(keys: Partial<Record<ServerProvider, string>>): string {
  return `# API Keys — local only (never commit this file)
# Copy api-keys.example.md to api-keys.local.md and fill in your keys.

OPENAI_API_KEY=${keys.openai || ""}
ANTHROPIC_API_KEY=${keys.anthropic || ""}
GEMINI_API_KEY=${keys.gemini || ""}
XAI_API_KEY=${keys.xai || ""}
NVIDIA_API_KEY=${keys.nvidia || ""}
DEEPSEEK_API_KEY=${keys.deepseek || ""}
MOONSHOT_API_KEY=${keys.kimi || ""}
`;
}

let saving = false;

export async function saveApiKeysToFile(updates: Partial<Record<ServerProvider, string>>) {
  if (saving) throw new Error("A key update is already in progress.");
  saving = true;
  const target = keysFilePath();
  const temp = target + "." + randomUUID();
  try {
    // A failed read must never turn into a write over existing keys.
    let text = await readFile(target, "utf8").catch((error: NodeJS.ErrnoException) => {
      if (error.code === "ENOENT") return serializeApiKeysFile({});
      throw error;
    });
    for (const provider of PROVIDERS) {
      const value = updates[provider];
      if (!value) continue;
      const name = ENV_MAP[provider];
      const line = name + "=" + value;
      const match = new RegExp("^[ \\t]*" + name + "[ \\t]*=.*$", "gm");
      text = match.test(text) ? text.replace(match, () => line) : text.trimEnd() + "\n" + line + "\n";
    }
    await writeFile(temp, text, { flag: "wx", mode: 0o600 });
    await rename(temp, target);
    fileCache = parseApiKeysFile(text);
    fileCacheTime = Date.now();
  } finally {
    saving = false;
    await unlink(temp).catch((error: NodeJS.ErrnoException) => {
      if (error.code !== "ENOENT") throw error;
    });
  }
}

export function providerKeyStatus(keys: Partial<Record<ServerProvider, string>>) {
  return Object.fromEntries(PROVIDERS.map((provider) => [provider, Boolean(keys[provider]?.trim())])) as Record<ServerProvider, boolean>;
}
