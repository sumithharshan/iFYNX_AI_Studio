import {
  getAllResolvedKeys,
  loadApiKeysFromFile,
  providerKeyStatus,
  saveApiKeysToFile,
  type ServerProvider,
} from "@/lib/server-api-keys";

export const runtime = "nodejs";

type Provider = ServerProvider;

function maskKeys(keys: Partial<Record<Provider, string>>) {
  return Object.fromEntries(
    Object.entries(keys).map(([provider, value]) => [
      provider,
      value?.trim() ? `${value.slice(0, 4)}…${value.slice(-4)}` : "",
    ])
  ) as Partial<Record<Provider, string>>;
}

export async function GET() {
  try {
    const fileKeys = await loadApiKeysFromFile(true);
    const resolved = await getAllResolvedKeys();
    const isProd = process.env.NODE_ENV === "production";

    return Response.json({
      file: "api-keys.local.md",
      keys: isProd ? {} : resolved,
      maskedKeys: maskKeys(resolved),
      fileKeys: isProd ? {} : fileKeys,
      status: providerKeyStatus(resolved),
      fileStatus: providerKeyStatus(fileKeys),
      production: isProd,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to read API keys file.";
    return new Response(message, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { keys?: Partial<Record<Provider, string>> };
    const keys = body.keys || {};
    await saveApiKeysToFile(keys);
    return Response.json({ ok: true, file: "api-keys.local.md", status: providerKeyStatus(keys) });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to save API keys file.";
    return new Response(message, { status: 500 });
  }
}
