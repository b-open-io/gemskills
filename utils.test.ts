import { describe, expect, test } from "bun:test";
import {
  IMAGE_MODEL_CAPABILITIES,
  getImageModel,
  isGeminiImageModel,
  resolveGeminiModelFlags,
  validateImageOptions,
} from "./utils";

describe("Gemini image model registry", () => {
  test("new Nano Banana models are registered", () => {
    for (const id of ["gemini-nano-banana-3", "gemini-nano-banana-2.1", "gemini-3.1-flash-lite-image"]) {
      expect(IMAGE_MODEL_CAPABILITIES[id]).toBeDefined();
    }
  });

  test("Nano Banana 3 accepts 8K and wide ratios, rejects 512", () => {
    expect(validateImageOptions("gemini-nano-banana-3", { imageSize: "8K", aspectRatio: "8:1" })).toBeNull();
    expect(validateImageOptions("gemini-nano-banana-3", { imageSize: "512" })).toContain("512");
    expect(validateImageOptions("gemini-nano-banana-2.1", { imageSize: "8K" })).toContain("8K");
  });

  test("Imagen and text models are not Gemini image models", () => {
    expect(isGeminiImageModel("imagen-4.0-generate-001")).toBe(false);
    expect(isGeminiImageModel("gemini-4-neon")).toBe(false);
    expect(isGeminiImageModel("gemini-nano-banana-3")).toBe(true);
  });

  test("getImageModel prefers the per-call override", () => {
    expect(getImageModel("gemini-nano-banana-2.1")).toBe("gemini-nano-banana-2.1");
  });
});

describe("resolveGeminiModelFlags", () => {
  test("no flags → no model", () => {
    expect(resolveGeminiModelFlags({})).toEqual({ consumedModelFlag: false });
  });

  test("--gemini-model selects the model", () => {
    expect(resolveGeminiModelFlags({ "gemini-model": "gemini-3-pro-image" }).model).toBe("gemini-3-pro-image");
  });

  test("--model with a Gemini id is consumed", () => {
    const r = resolveGeminiModelFlags({ model: "gemini-nano-banana-3" });
    expect(r).toEqual({ model: "gemini-nano-banana-3", consumedModelFlag: true });
  });

  test("--model with an OpenAI id is left alone", () => {
    expect(resolveGeminiModelFlags({ model: "sunburst" })).toEqual({ consumedModelFlag: false });
  });

  test("errors: unknown id, conflicting provider, conflicting --model", () => {
    expect(resolveGeminiModelFlags({ "gemini-model": "gemini-4-neon" }).error).toContain("Unknown");
    expect(resolveGeminiModelFlags({ "gemini-model": "gemini-nano-banana-3", provider: "openai" }).error).toContain("--provider gemini");
    expect(resolveGeminiModelFlags({ "gemini-model": "gemini-nano-banana-3", model: "gemini-3-pro-image" }).error).toContain("conflicts");
  });
});
