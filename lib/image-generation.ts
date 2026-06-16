import type { ImageAccountTier, ImageGenerationSettings } from "./types";

/** Curated Gemini image models — uses your existing GEMINI_API_KEY (Google AI Studio). */
export const GEMINI_IMAGE_MODELS: {
  id: string;
  label: string;
  tier: ImageAccountTier;
  description: string;
}[] = [
  {
    id: "gemini-2.5-flash-image",
    label: "Gemini 2.5 Flash Image",
    tier: "free",
    description: "Free-tier image generation (Nano Banana). Daily quota on Google AI Studio.",
  },
  {
    id: "gemini-2.0-flash-preview-image-generation",
    label: "Gemini 2.0 Flash Image (preview)",
    tier: "free",
    description: "Preview image model; availability varies by account.",
  },
  {
    id: "gemini-3.1-flash-image-preview",
    label: "Gemini 3.1 Flash Image",
    tier: "free",
    description: "Newer Flash image model when available on your free tier.",
  },
  {
    id: "gemini-3-pro-image-preview",
    label: "Gemini 3 Pro Image",
    tier: "paid",
    description: "Higher-quality images; requires paid Gemini API billing.",
  },
  {
    id: "imagen-4.0-fast-generate-001",
    label: "Imagen 4 Fast",
    tier: "paid",
    description: "Dedicated Imagen 4 model (paid). Best for production image quality.",
  },
];

export const DEFAULT_IMAGE_GENERATION: ImageGenerationSettings = {
  enabled: true,
  accountTier: "free",
  freeModel: "gemini-2.5-flash-image",
  paidModel: "gemini-3-pro-image-preview",
};

export function imageModelsForTier(tier: ImageAccountTier) {
  return GEMINI_IMAGE_MODELS.filter((model) => model.tier === tier);
}

/** Pick the model id from settings based on the user's declared account tier. */
export function resolveImageModel(settings: ImageGenerationSettings): string {
  return settings.accountTier === "paid" ? settings.paidModel : settings.freeModel;
}

export function imageModelLabel(modelId: string): string {
  return GEMINI_IMAGE_MODELS.find((model) => model.id === modelId)?.label || modelId;
}

export type GeminiImagePart = { type: "text"; text: string } | { type: "image"; mimeType: string; dataUrl: string };

/** True when the model id uses the Imagen predict API (not generateContent). */
export function isImagenModel(modelId: string): boolean {
  return modelId.startsWith("imagen-");
}

/**
 * Call Gemini / Imagen image APIs with the resolved API key.
 * Returns text captions (if any) and base64 data URLs for generated images.
 */
export async function generateGeminiImages(
  apiKey: string,
  modelId: string,
  prompt: string,
  referenceDataUrl?: string
): Promise<GeminiImagePart[]> {
  if (isImagenModel(modelId)) {
    return generateImagen(apiKey, modelId, prompt);
  }
  return generateGeminiContentImage(apiKey, modelId, prompt, referenceDataUrl);
}

async function generateGeminiContentImage(
  apiKey: string,
  modelId: string,
  prompt: string,
  referenceDataUrl?: string
): Promise<GeminiImagePart[]> {
  const parts: Array<{ text?: string; inline_data?: { mime_type: string; data: string } }> = [];

  if (referenceDataUrl) {
    const parsed = parseDataUrl(referenceDataUrl);
    if (parsed) parts.push({ inline_data: { mime_type: parsed.mimeType, data: parsed.base64 } });
  }
  parts.push({ text: prompt });

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelId)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const upstream = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ role: "user", parts }],
      generationConfig: { responseModalities: ["TEXT", "IMAGE"] },
    }),
  });

  const raw = await upstream.text();
  if (!upstream.ok) {
    throw new Error(parseGeminiImageError(raw, upstream.status));
  }

  return parseGeminiGenerateContent(raw);
}

/** Imagen models use the :predict endpoint with a different payload shape. */
async function generateImagen(apiKey: string, modelId: string, prompt: string): Promise<GeminiImagePart[]> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelId)}:predict?key=${encodeURIComponent(apiKey)}`;
  const upstream = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      instances: [{ prompt }],
      parameters: { sampleCount: 1 },
    }),
  });

  const raw = await upstream.text();
  if (!upstream.ok) {
    throw new Error(parseGeminiImageError(raw, upstream.status));
  }

  const json = JSON.parse(raw) as {
    predictions?: Array<{ bytesBase64Encoded?: string; mimeType?: string }>;
  };

  const output: GeminiImagePart[] = [];
  for (const prediction of json.predictions || []) {
    if (!prediction.bytesBase64Encoded) continue;
    const mimeType = prediction.mimeType || "image/png";
    output.push({
      type: "image",
      mimeType,
      dataUrl: `data:${mimeType};base64,${prediction.bytesBase64Encoded}`,
    });
  }
  if (!output.length) throw new Error("Imagen returned no image. Check that billing is enabled for paid models.");
  return output;
}

function parseGeminiGenerateContent(raw: string): GeminiImagePart[] {
  const json = JSON.parse(raw) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string; inlineData?: { mimeType?: string; data?: string } }> };
    }>;
  };

  const output: GeminiImagePart[] = [];
  const parts = json.candidates?.[0]?.content?.parts || [];
  for (const part of parts) {
    if (part.text) output.push({ type: "text", text: part.text });
    if (part.inlineData?.data) {
      const mimeType = part.inlineData.mimeType || "image/png";
      output.push({
        type: "image",
        mimeType,
        dataUrl: `data:${mimeType};base64,${part.inlineData.data}`,
      });
    }
  }
  if (!output.some((part) => part.type === "image")) {
    throw new Error("Gemini returned no image. Your API key may be on the free tier — try a free image model in Settings, or upgrade for Pro/Imagen models.");
  }
  return output;
}

function parseDataUrl(dataUrl: string): { mimeType: string; base64: string } | null {
  const match = dataUrl.match(/^data:(.*?);base64,(.*)$/);
  if (!match) return null;
  return { mimeType: match[1] || "image/png", base64: match[2] };
}

/** Sanitize provider errors — never leak API keys. */
export function parseGeminiImageError(raw: string, status: number): string {
  const text = raw.trim();
  try {
    const json = JSON.parse(text) as { error?: { message?: string; status?: string } };
    const message = json.error?.message || "";
    if (/billing|paid|quota|rate limit|resource exhausted|429/i.test(message) || status === 429) {
      return "Gemini image quota exceeded or model requires a paid plan. In Settings → Image generation, use a free model or switch Account tier to Paid after enabling billing.";
    }
    if (/not found|not supported|invalid model/i.test(message) || status === 404) {
      return `Image model not available on your account (${status}). Pick another model in Settings → Image generation.`;
    }
    if (/api key|permission|403|401/i.test(message) || status === 401 || status === 403) {
      return "Invalid Gemini API key. Add GEMINI_API_KEY in Settings or Vercel environment variables.";
    }
    if (message) return `Gemini image: ${message}`;
  } catch {
    // not JSON
  }
  return text.length > 280 ? `${text.slice(0, 280)}…` : text || `Gemini image request failed (${status}).`;
}
