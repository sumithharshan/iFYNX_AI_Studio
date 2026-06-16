import { describe, expect, it } from "vitest";
import { DEFAULT_IMAGE_GENERATION, resolveImageModel } from "../lib/image-generation";

describe("image generation settings", () => {
  it("uses free model on free tier", () => {
    expect(resolveImageModel({ ...DEFAULT_IMAGE_GENERATION, accountTier: "free" })).toBe("gemini-2.5-flash-image");
  });

  it("uses paid model on paid tier", () => {
    expect(resolveImageModel({ ...DEFAULT_IMAGE_GENERATION, accountTier: "paid" })).toBe("gemini-3-pro-image-preview");
  });
});
