import { checkStudioAccess } from "../../../lib/studio-access";
import { getResolvedApiKey } from "@/lib/server-api-keys";
import { ImageRequestError, generateGeminiImages, imageModelLabel, resolveImageModel } from "@/lib/image-generation";
import type { ImageGenerationSettings } from "@/lib/types";

export const runtime = "nodejs";

type Body = {
  prompt?: string;
  apiKey?: string;
  imageGeneration?: ImageGenerationSettings;
  /** Optional reference image (data URL) for edit/variation flows. */
  referenceDataUrl?: string;
  /** Override account tier for this request only. */
  accountTier?: ImageGenerationSettings["accountTier"];
};

export async function POST(request: Request) {
  const denied = await checkStudioAccess(request);
  if (denied) return denied;
  try {
    const body = (await request.json()) as Body;
    const prompt = body.prompt?.trim();
    if (!prompt) return new Response("Missing image prompt.", { status: 400 });

    const imageSettings: ImageGenerationSettings = {
      enabled: body.imageGeneration?.enabled ?? true,
      accountTier: body.accountTier || body.imageGeneration?.accountTier || "free",
      freeModel: body.imageGeneration?.freeModel || "gemini-2.5-flash-image",
      paidModel: body.imageGeneration?.paidModel || "gemini-3-pro-image-preview",
    };

    if (!imageSettings.enabled) {
      return new Response("Image generation is disabled in Settings.", { status: 400 });
    }

    const apiKey = await getResolvedApiKey("gemini", body.apiKey);
    if (!apiKey) {
      return new Response("Missing Gemini API key. Add GEMINI_API_KEY in Settings or Vercel env vars.", { status: 400 });
    }

    const modelId = resolveImageModel(imageSettings);
    const parts = await generateGeminiImages(apiKey, modelId, prompt, body.referenceDataUrl);

    const images = parts
      .filter((part): part is Extract<typeof part, { type: "image" }> => part.type === "image")
      .map((part) => ({ mimeType: part.mimeType, dataUrl: part.dataUrl }));

    const text = parts
      .filter((part): part is Extract<typeof part, { type: "text" }> => part.type === "text")
      .map((part) => part.text)
      .join("\n")
      .trim();

    return Response.json({
      ok: true,
      model: modelId,
      modelLabel: imageModelLabel(modelId),
      tier: imageSettings.accountTier,
      images,
      text: text || undefined,
    });
  } catch (error) {
    if (error instanceof ImageRequestError) return new Response(error.message, { status: 502 });
    return new Response("Image generation failed.", { status: 500 });
  }
}
