# Changelog

## 0.0.73

Newest Gemini image models (checked 2026-12-15 against the Gemini API model list, the image-generation guide, and the release notes).

- **New default Gemini image model**: `gemini-nano-banana-3` (Nano Banana 3, GA 2026-12-08, Google's recommended model for new projects). It replaces `gemini-3.1-flash-image`, which Google deprecated on 2026-10-06. `GEMINI_IMAGE_MODEL` still overrides it.
- **New models in the capability table**: `gemini-nano-banana-3` (1K/2K/4K/8K, 14 aspect ratios including 1:4, 4:1, 1:8, 8:1, 14 inputs), `gemini-nano-banana-2.1` (1K/2K/4K, same ratios, 14 inputs), `gemini-3.1-flash-lite-image` (1K/2K/4K, standard ratios), plus the preview aliases `gemini-3.1-flash-image-preview`, `gemini-3-pro-image-preview`, and `nano-banana-pro-preview`. Live checks: Nano Banana 3 at 8:1 1K, Nano Banana 2.1 at 1:8 1K, Flash Lite at 16:9 1K, and a Nano Banana 3 edit through `edit.ts`. Both Nano Banana 3 and 2.1 return HTTP 400 for `512`.
- **Per-call Gemini model**: `generate-image` and `edit-image` take `--gemini-model <id>`, and `--model` also accepts a Gemini image id. Either one sets `--provider gemini` and stops with an error if another provider is named. The scripts print `Model: <id>` on stdout.
- **imageConfig**: fields a model does not accept are left out of the request (none of the current image models need this).
- **Style tiles** request `1K` instead of `512`. Nano Banana 3 rejects `512`, and `gemini-3.1-flash-image` returned 1K for it anyway.
- **Docs**: edit-image no longer says edits default to `gemini-3-pro-image` on the Gemini path or that Gemini is the default edit provider (auto-pick is `openai > gemini`). `gemini-4-neon` is a text model, not an image model, and is not listed.
- **OpenAI and xAI**: unchanged.

## 0.0.72

GPT Image 2.6 default (checked 2026-11-07 against the OpenAI, xAI, and Google model lists).

- **OpenAI**: `--model flare|sunburst` and the full ids now map to `gpt-image-2.6-flare` and `gpt-image-2.6-sunburst`. Sunburst is the default (finals, more consistent edits). Flare is documented for fast drafts. Size, quality, transparent, and edits handling were re-tested on 2.6.
- **Auto-pick**: edit now ranks `openai > gemini` (image already did). Gemini-only flags (`--mode`, `--count`, `--seed`, `--guidance`, `--negative`, `--style`) still route to Gemini.
- **generate-icon**: new OpenAI path (`--provider`, `--model`) for the master image, with the existing background-removal pipeline.
- **xAI**: image default is `grok-imagine-image-2.0` (the old `grok-imagine-image-quality` id is no longer in the model list).
- **Docs**: README has a feature table and a per-skill provider table. Every skill states its provider support. The content agent, setup flow, and codex adapter describe the three providers.
- **Not changed, flagged**: Google lists `gemini-nano-banana-2.1`, a newer Flash-tier image model. The Gemini key in the test environment was rejected, so the Gemini path was not live-tested and the default stays `gemini-3.1-flash-image` / `gemini-3-pro-image`.

## 0.0.71

GPT Image 2.5 sizes and quality (API rules checked 2026-09-23 against docs and live probes).

- **Custom sizes**: `--size` takes `1K|2K|4K` or an exact `WxH` for openai. `--aspect` takes any `W:H` from 1:3 to 3:1. The script computes a valid size (edges divisible by 16, max edge 3840, 655,360–8,294,400 px). It stops with an error for an invalid size. It never sends `auto` in place of an invalid size. Before, any aspect except 1:1, 16:9, 4:3, 9:16, and 3:4 became `auto`, and 16:9 produced 3:2.
- **Quality flag**: new `--quality low|medium|high|xhigh|max|auto` for openai. `--size` no longer sets the quality. Before, `--size 4K` gave a high-quality image at the default size.
- **edit-image**: the Gemini JPEG quality flag is now `--jpeg-quality`, so `--quality` has one meaning. Each flag stops with an error on the wrong provider.
- **Cost**: per-model price table (text input $5, image input $8, image output $30 per 1M tokens for both 2.5 variants). Models without an entry print "no price data".

## 0.0.70

Codex plugin catalog icons (product-plugin icon sweep).

- Wire official gemskills catalog art into `.codex-plugin/plugin.json` as `composerIcon` and `logo`.
- Ship `assets/icon.png` and `assets/logo.png` from `https://bopen.ai/images/catalog/plugins/gemskills.png`.

## 0.0.69

GPT Image 2.5 upgrade (Lisa/Luke policy locked 2026-09-08).

- **Flare default**: OpenAI image/edit model is `gpt-image-2.5-flare` (direct API id; never `openai/` prefix).
- **Sunburst opt-in**: `gpt-image-2.5-sunburst` via `--model sunburst` or `OPENAI_IMAGE_MODEL`.
- **Transparency supported** on Image 2.5 (`background=transparent`, CLI `--transparent`). No longer forces Gemini.
- Gemini remains unique for **style tiles** and a **dedicated negative** parameter.
- Capability matrix + auto-pick updated; ranking still `openai > gemini > xai` for image.
- Prompt guides, setup, README, and Lisa agent strings updated off bare `gpt-image-2`.
- Models verified September 2026.
