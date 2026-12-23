import {
  getAllResolvedKeys, isProvider, loadApiKeysFromFile, providerKeyStatus, saveApiKeysToFile,
  type ServerProvider,
} from "../../../lib/server-api-keys";
import { checkStudioAccess, localStudioRequest } from "../../../lib/studio-access";

export const runtime = "nodejs";

function canWrite(request: Request) {
  return process.env.NODE_ENV === "development" && localStudioRequest(request);
}

async function keyStatus(request: Request) {
  await loadApiKeysFromFile(true);
  return Response.json({
    status: providerKeyStatus(await getAllResolvedKeys()),
    writable: canWrite(request),
  }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function GET(request: Request) {
  const denied = await checkStudioAccess(request);
  if (denied) return denied;
  return keyStatus(request);
}

export async function POST(request: Request) {
  const denied = await checkStudioAccess(request);
  if (denied) return denied;
  if (!canWrite(request) || !request.headers.has("origin")) {
    return new Response("Key changes require the local development UI.", { status: 403 });
  }
  const badRequest = () => new Response("Enter a valid provider key.", { status: 400 });
  if (Number(request.headers.get("content-length")) > 32768) return badRequest();
  const body = await request.json().catch(() => null);
  if (!body?.keys || typeof body.keys !== "object" || Array.isArray(body.keys)) return badRequest();

  const updates: Partial<Record<ServerProvider, string>> = {};
  for (const [provider, value] of Object.entries(body.keys)) {
    if (!isProvider(provider) || typeof value !== "string" || !/^[!-~]{1,4096}$/.test(value) || /["']/.test(value)) {
      return badRequest();
    }
    updates[provider] = value;
  }
  if (!Object.keys(updates).length) return badRequest();
  try {
    await saveApiKeysToFile(updates);
    return await keyStatus(request);
  } catch {
    return new Response("Could not save keys. Check local file permissions and retry.", { status: 500 });
  }
}
