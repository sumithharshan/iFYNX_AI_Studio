import { checkStudioAccess } from "../../../lib/studio-access";
import { isProvider, getResolvedApiKey, type ServerProvider } from "@/lib/server-api-keys";
import { MODELS } from "@/lib/model-registry";

export const runtime = "nodejs";

type Provider = ServerProvider;

async function listOpenAICompatibleModels(baseUrl: string, key: string): Promise<string[]> {
  const response = await fetch(`${baseUrl}/models`, {
    headers: { Authorization: `Bearer ${key}` },
  });
  if (!response.ok) {
    const text = await response.text();
    throw new Error(text || `HTTP ${response.status}`);
  }
  const data = (await response.json()) as { data?: Array<{ id?: string }> };
  return (data.data || []).map((item) => item.id || "").filter(Boolean);
}

async function listProviderModels(provider: Provider, key: string): Promise<string[]> {
  if (provider === "openai") return listOpenAICompatibleModels("https://api.openai.com/v1", key);
  if (provider === "xai") return listOpenAICompatibleModels("https://api.x.ai/v1", key);
  if (provider === "nvidia") {
    return listOpenAICompatibleModels(process.env.NVIDIA_BASE_URL || "https://integrate.api.nvidia.com/v1", key);
  }
  if (provider === "deepseek") return listOpenAICompatibleModels("https://api.deepseek.com/v1", key);
  if (provider === "kimi") return listOpenAICompatibleModels("https://api.moonshot.ai/v1", key);
  return MODELS.filter((model) => model.provider === provider).map((model) => model.id);
}

export async function POST(request: Request) {
  const denied = await checkStudioAccess(request);
  if (denied) return denied;
  try {
    const body = (await request.json()) as { provider?: Provider; apiKey?: string };
    const provider = body.provider;
    if (!isProvider(provider)) return new Response("Missing provider.", { status: 400 });

    const key = await getResolvedApiKey(provider, body.apiKey);
    if (!key) return new Response(`Missing ${provider} API key.`, { status: 400 });

    const models = await listProviderModels(provider, key);
    const registryIds = MODELS.filter((model) => model.provider === provider).map((model) => model.id);
    const available = registryIds.filter((id) => models.includes(id));
    const extra = models.filter((id) => !registryIds.includes(id)).slice(0, 40);

    return Response.json({
      ok: true,
      provider,
      models,
      registryAvailable: available,
      extraModels: extra,
      verified: provider === "openai" || provider === "xai" || provider === "nvidia" || provider === "deepseek" || provider === "kimi",
    });
  } catch {
    return new Response("Could not list models. Check your provider settings.", { status: 500 });
  }
}
