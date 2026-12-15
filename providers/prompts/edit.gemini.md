---
provider: gemini
task: edit
model: gemini-nano-banana-3
version: 1
---

# Prompt guide — Gemini Nano Banana (edit; `gemini-nano-banana-3` default)

Gemini is the default editor: conversational edits, inpainting, outpainting,
style transfer, transparency, and multi-image composition. The detailed
guidance lives in the `edit-image` skill's own SKILL.md and
`skills/generate-image/references/prompt-guide.md`.

## Gemini-specific levers (other providers lack these)
- **Negative prompts** as a true parameter.
- **Style tiles** for style-consistent edits.

Transparency is also supported on OpenAI Image 2.6 (`--transparent`).

## Essentials
- Describe the change precisely and how it integrates (lighting, perspective,
  materials). Reference unchanged regions to keep them stable.
- Prefer Gemini whenever the edit needs a style tile or a true negative
  prompt; otherwise Image 2.6 (`gpt-image-2.6-sunburst`) is a strong alternative
  for masked inpainting, multi-image compositing, and transparent PNG.
