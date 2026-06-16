import { readFile, writeFile } from "fs/promises";
import path from "path";

export type ServerProvider = "openai" | "anthropic" | "gemini" | "xai" | "nvidia" | "deepseek";

const PROVIDERS: ServerProvider[] = ["openai", "anthropic", "gemini", "xai", "nvidia", "deepseek"];

const ENV_MAP: Record<ServerProvider, string> = {
  openai: "OPENAI_API_KEY",
  anthropic: "ANTHROPIC_API_KEY",
  gemini: "GEMINI_API_KEY",
  xai: "XAI_API_KEY",
  nvidia: "NVIDIA_API_KEY",
  deepseek: "DEEPSEEK_API_KEY",
};

const ENV_TO_PROVIDER: Record<string, ServerProvider> = {
  OPENAI_API_KEY: "openai",
  ANTHROPIC_API_KEY: "anthropic",
  GEMINI_API_KEY: "gemini",
  XAI_API_KEY: "xai",
  NVIDIA_API_KEY: "nvidia",
  DEEPSEEK_API_KEY: "deepseek",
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
  if (passed?.trim()) return passed.trim();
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
`;
}

export async function saveApiKeysToFile(keys: Partial<Record<ServerProvider, string>>): Promise<void> {
  await writeFile(keysFilePath(), serializeApiKeysFile(keys), "utf-8");
  fileCache = keys;
  fileCacheTime = Date.now();
}

export function providerKeyStatus(keys: Partial<Record<ServerProvider, string>>) {
  return Object.fromEntries(PROVIDERS.map((provider) => [provider, Boolean(keys[provider]?.trim())])) as Record<ServerProvider, boolean>;
}
