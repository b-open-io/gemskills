#!/usr/bin/env bun
import { existsSync } from "fs";
import { readFile } from "fs/promises";
import { resolve } from "path";
import type { Image } from "@google/genai";
const { resolvePluginRoot } = await import(resolve(import.meta.dir, "../../../resolve-root.ts")).catch(async () => {
  // Fallback: find resolve-root.ts via env var or Claude Code plugin paths
  const _tryPaths = [process.env.GEMSKILLS_ROOT || ""];
  const home = process.env.HOME || process.env.USERPROFILE || "";
  try {
    const d = JSON.parse((await import("fs")).readFileSync(resolve(home, ".claude/plugins/installed_plugins.json"), "utf-8"));
    const ip = d.plugins?.["gemskills@b-open-io"]?.[0]?.installPath;
    if (ip) _tryPaths.push(ip);
  } catch {}
  try {
    const cd = resolve(home, ".claude/plugins/cache/b-open-io/gemskills");
    const vs = (await import("fs")).readdirSync(cd).filter((v: string) => /^\d+\./.test(v)).sort();
    for (let i = vs.length - 1; i >= 0; i--) _tryPaths.push(resolve(cd, vs[i]));
  } catch {}
  for (const p of _tryPaths) {
    try { if (p) return await import(resolve(p, "resolve-root.ts")); } catch {}
  }
  throw new Error("Cannot find gemskills. Set GEMSKILLS_ROOT or: claude plugin install gemskills@b-open-io");
});
const PLUGIN_ROOT = resolvePluginRoot(import.meta.dir);
const { callGeminiImage, validateImageOptions, getImageModel, resolveGeminiModelFlags } = await import(resolve(PLUGIN_ROOT, "utils.ts")) as typeof import("../../../utils");
type GeminiImageResult = import("../../../utils").GeminiImageResult;
const { getApiKey, loadImage, saveImage, parseArgs, generateTimestampFilename } = await import(resolve(PLUGIN_ROOT, "shared.ts")) as typeof import("../../../shared");
const { openaiImage, openaiEdit, resolveImageModelFlag, resolveOpenAISize, parseOpenAIQuality } = await import(resolve(PLUGIN_ROOT, "providers/openai.ts")) as typeof import("../../../providers/openai");
const { xaiImage } = await import(resolve(PLUGIN_ROOT, "providers/xai.ts")) as typeof import("../../../providers/xai");
const { resolveProvider } = await import(resolve(PLUGIN_ROOT, "providers/config.ts")) as typeof import("../../../providers/config");
type Capability = import("../../../providers/types").Capability;
type Style = import("../../../shared").Style;
type StylesRegistry = import("../../../shared").StylesRegistry;

const STYLES_PATH = resolve(PLUGIN_ROOT, "skills/browsing-styles/assets/styles.json");
const TILES_DIR = resolve(PLUGIN_ROOT, "skills/browsing-styles/assets/tiles");

async function loadStyle(
  styleId: string
): Promise<{ style: Style; tileImage: Image | null } | null> {
  if (!existsSync(STYLES_PATH)) {
    console.error("Warning: styles.json not found, ignoring --style");
    return null;
  }
  const content = await readFile(STYLES_PATH, "utf-8");
  const registry: StylesRegistry = JSON.parse(content);
  const style = registry.styles.find(
    (s) => s.id === styleId || s.shortName === styleId
  );
  if (!style) {
    console.error(`Warning: Style "${styleId}" not found`);
    return null;
  }

  const tilePath = resolve(TILES_DIR, `${style.id}.png`);
  const tileImage = existsSync(tilePath) ? await loadImage(tilePath) : null;

  return { style, tileImage };
}

const { positional, flags, multi, booleans } = parseArgs();
const prompt = positional.join(" ");

if (!prompt) {
  console.error("Error: Prompt required");
  console.error("Usage: bun run generate.ts \"prompt\" [options]");
  console.error("Options:");
  console.error("  --input <path>    Reference image (can specify multiple times, up to 14)");
  console.error("  --style <id>      Apply style from styles.json");
  console.error("  --size <1K|2K|4K> Image size (default: model decides). openai also takes WxH,");
  console.error("                    e.g. 3840x1280 (edges divisible by 16, max edge 3840)");
  console.error("  --aspect <ratio>  gemini: 1:1, 2:3, 3:2, 3:4, 4:3, 4:5, 5:4, 9:16, 16:9, 21:9");
  console.error("                    (+ 1:4, 4:1, 1:8, 8:1 on gemini-nano-banana-3 / -2.1)");
  console.error("                    openai: any W:H from 1:3 to 3:1");
  console.error("  --quality <q>     openai only: low | medium | high | xhigh | max | auto (default auto)");
  console.error("  --negative <text> Negative prompt");
  console.error("  --count <n>       Number of images (1-4)");
  console.error("  --seed <n>        Random seed");
  console.error("  --output <path>   Output file path");
  console.error("  --transparent     Transparent/alpha background (OpenAI background=transparent)");
  console.error("  --provider <name> gemini | openai | xai (default: auto-pick by available keys)");
  console.error("  --model <id>      flare | sunburst | gpt-image-2.6-flare | gpt-image-2.6-sunburst");
  console.error("                    (sets openai + API model). Legacy provider aliases");
  console.error("                    gemini|openai|xai|grok are deprecated — use --provider");
  console.error("                    A Gemini image id (e.g. gemini-nano-banana-3) selects gemini");
  console.error("  --gemini-model <id> Gemini image model for this call (sets --provider gemini).");
  console.error("                    Default: GEMINI_IMAGE_MODEL or gemini-nano-banana-3");
  process.exit(1);
}

const options: any = {};
// Size and aspect are validated per provider below (gemini: validateImageOptions, openai: resolveOpenAISize).
if (flags.size) options.imageSize = flags.size;
if (flags.aspect) options.aspectRatio = flags.aspect;
if (flags.negative) options.negativePrompt = flags.negative;
if (flags.count) options.numberOfImages = parseInt(flags.count);
if (flags.guidance) options.guidanceScale = parseFloat(flags.guidance);
if (flags.seed) options.seed = parseInt(flags.seed);

// Load input images
const inputPaths = multi.input;
if (inputPaths.length > 0) {
  console.error(`Loading ${inputPaths.length} reference image(s)...`);
  const inputImages: Image[] = [];
  for (const path of inputPaths) {
    const img = await loadImage(path);
    if (img) {
      inputImages.push(img);
      console.error(`  ✓ ${path}`);
    }
  }
  if (inputImages.length > 0) {
    options.inputImages = inputImages;
  }
}

let finalPrompt = prompt;
let styleHints = ""; // textual style hints, reused by non-Gemini providers (no tile)
const styleId = flags.style;
if (styleId) {
  const loaded = await loadStyle(styleId);
  if (loaded) {
    const { style, tileImage } = loaded;
    console.error(`Applying style: ${style.name}`);
    styleHints = style.promptHints;
    finalPrompt = `${style.promptHints}, ${prompt}`;

    if (tileImage) {
      console.error(`  Using tile reference: tiles/${style.id}.png`);
      if (!options.inputImages) options.inputImages = [];
      options.inputImages.unshift(tileImage);
      finalPrompt = `Match the artistic style, color palette, textures, and visual technique from the reference image — do not copy its subject matter. ${finalPrompt}`;
    }
    console.error("");
  }
}

const wantTransparent = booleans.has("transparent") || flags.transparent === "true";

// Derive the capabilities THIS request needs, then resolve the provider.
const caps: Capability[] = [];
if (styleId) caps.push("styleTile");
if (inputPaths.length > 0) caps.push("multiRef");
if (flags.negative) caps.push("negative");
if (wantTransparent) caps.push("transparent");

// --gemini-model <id> (or --model <gemini id>) picks the Gemini image model and implies gemini.
const geminiFlags = resolveGeminiModelFlags(flags);
if (geminiFlags.error) {
  console.error(`Error: ${geminiFlags.error}`);
  process.exit(1);
}
// --provider is preferred. --model is Sunburst/Flare (openai) or a deprecated provider alias.
const modelFlag = resolveImageModelFlag(geminiFlags.consumedModelFlag ? undefined : flags.model);
if (modelFlag.deprecatedAlias) {
  console.error("Warning: --model as a provider alias is deprecated; use --provider instead.\n");
}
let explicit = flags.provider || (geminiFlags.model ? "gemini" : modelFlag.provider);
const openaiModel = modelFlag.openaiModel;

const { provider, source } = await resolveProvider("image", { explicit, caps });
console.error(`Provider: ${provider}${source === "auto" ? " (auto-picked)" : ` (${source})`}\n`);
if (flags.quality && provider !== "openai") {
  console.error(`Error: --quality is openai only (provider is ${provider}).`);
  process.exit(1);
}

const descriptor = prompt.split(" ").slice(0, 4).join(" ");
const count = options.numberOfImages;

/** Build a prompt for providers that lack style tiles / negative params. */
function plainPrompt(): string {
  let p = styleHints ? `${styleHints}, ${prompt}` : prompt;
  if (flags.negative) p += `\n\nAvoid: ${flags.negative}.`;
  return p;
}

/** Warn when an explicitly chosen non-Gemini provider can't honor a feature. */
function warnUnsupported(name: string) {
  const lost: string[] = [];
  if (styleId) lost.push("style tile (text hints kept)");
  if (flags.negative) lost.push("native negative prompt (folded into text)");
  // xAI image is text-only; OpenAI does image-to-image via its edits endpoint.
  if (name === "xai" && inputPaths.length > 0) lost.push("reference images");
  if (lost.length) console.error(`Note: ${name} ignores: ${lost.join(", ")}. Use --provider gemini for these.\n`);
}

if (provider === "gemini") {
  const imageModel = getImageModel(geminiFlags.model);
  options.model = imageModel;
  const validationError = validateImageOptions(imageModel, {
    imageSize: options.imageSize,
    aspectRatio: options.aspectRatio,
    inputImages: options.inputImages,
  });
  if (validationError) {
    console.error(`Error: ${validationError}`);
    process.exit(1);
  }
  const apiKey = getApiKey();
  console.error(`Model: ${imageModel}`);
  console.error("Generating image...\n");
  const result: GeminiImageResult = await callGeminiImage(apiKey, finalPrompt, options);
  console.log(`Model: ${result.model ?? imageModel}`);

  if (result.text) console.log(`Model comment: ${result.text}\n`);

  if (result.images.length === 0) {
    console.error("Error: No images returned. The prompt was likely blocked by the content filter.");
    console.error("Try rephrasing — avoid named IP (e.g. 'Simpsons'), real people, or violent/explicit content.");
    if (result.text) console.error(`Model response: ${result.text}`);
    process.exit(1);
  }

  for (let i = 0; i < result.images.length; i++) {
    const img = result.images[i];
    const outputPath = flags.output;
    const finalPath =
      outputPath && result.images.length > 1
        ? outputPath.replace(/(\.\w+)$/, `_${i + 1}$1`)
        : outputPath;
    const savedPath = await saveImage(img.data, img.mimeType, finalPath, descriptor);
    console.log(`✓ Saved: ${savedPath}`);
  }
} else if (provider === "openai") {
  warnUnsupported("openai");
  let size: string;
  let quality: ReturnType<typeof parseOpenAIQuality>;
  try {
    size = resolveOpenAISize(flags.size, flags.aspect);
    quality = parseOpenAIQuality(flags.quality);
  } catch (e) {
    console.error(`Error: ${(e as Error).message}`);
    process.exit(1);
  }
  console.error(`Size: ${size}, quality: ${quality}`);
  const out = flags.output || generateTimestampFilename(descriptor, "png");
  // Reference/input images → image-to-image via the edits endpoint (Image 2.6
  // generations can't take images; edits accepts up to 16).
  const background = wantTransparent ? "transparent" as const : undefined;
  const res = inputPaths.length > 0
    ? await openaiEdit(plainPrompt(), {
        images: inputPaths,
        model: openaiModel,
        size,
        quality,
        background,
        outputPath: out,
      })
    : await openaiImage(plainPrompt(), {
        model: openaiModel,
        size,
        quality,
        n: count,
        background,
        outputPath: out,
      });
  for (const p of res.paths) console.log(`✓ Saved: ${p}`);
  console.error(res.costUsd != null ? `Cost: ~$${res.costUsd.toFixed(4)}` : `Cost: no price data for ${res.model}`);
} else {
  // xai
  warnUnsupported("xai");
  const resMap: Record<string, string> = { "1K": "1k", "2K": "2k", "4K": "2k" };
  const out = flags.output || generateTimestampFilename(descriptor, "jpg");
  const res = await xaiImage(plainPrompt(), {
    aspectRatio: flags.aspect,
    resolution: flags.size ? resMap[flags.size] : undefined,
    n: count,
    outputPath: out,
  });
  for (const p of res.paths) console.log(`✓ Saved: ${p}`);
  if (res.costUsd != null) console.error(`Cost: ~$${res.costUsd.toFixed(4)}`);
}

// Output only the path - do not read the image back into context.
// Instruct the user to visually inspect the generated image.
