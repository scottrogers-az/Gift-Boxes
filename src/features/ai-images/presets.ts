export type AiPresetId = "product_scene" | "banner_ideas" | "from_scratch";

export const AI_ASPECT_RATIOS = [
  { value: "16:9", label: "Wide (16:9), email hero" },
  { value: "3:2", label: "Landscape (3:2)" },
  { value: "1:1", label: "Square (1:1)" },
  { value: "3:4", label: "Portrait (3:4)" },
] as const;

export type AiAspectRatio = (typeof AI_ASPECT_RATIOS)[number]["value"];

export interface AiPreset {
  id: AiPresetId;
  name: string;
  description: string;
  endpoint: string;
  usesProduct: boolean;
  maxImages: number;
  promptHint: string;
}

export const AI_PRESETS: AiPreset[] = [
  {
    id: "product_scene",
    name: "Product scene",
    description: "Puts one of your products in a styled scene (Higgsfield Marketing Studio).",
    endpoint: "marketing-studio/image/flare",
    usesProduct: true,
    maxImages: 1,
    promptHint: "On a sunlit kitchen bench with fresh lemons, soft natural shadows, editorial photo",
  },
  {
    id: "banner_ideas",
    name: "Banner ideas",
    description: "Turns a short brief into 1–4 different ad concepts (Higgsfield Ads Studio).",
    endpoint: "higgsfield/ads-studio/v1.0",
    usesProduct: true,
    maxImages: 4,
    promptHint: "Summer sale banner, 30% off, bright and fresh, headline: Summer starts here",
  },
  {
    id: "from_scratch",
    name: "From scratch",
    description: "Any image from a description, no product reference.",
    endpoint: "marketing-studio/image/flare",
    usesProduct: false,
    maxImages: 1,
    promptHint: "Flat lay of summer picnic essentials on a linen cloth, warm afternoon light",
  },
];

export function findPreset(id: unknown): AiPreset | undefined {
  return AI_PRESETS.find((p) => p.id === id);
}

/** The request body for a preset, per Higgsfield's model schemas. */
export function presetInput(
  preset: AiPreset,
  prompt: string,
  aspectRatio: AiAspectRatio,
  count: number,
  referenceUrls: string[],
): Record<string, unknown> {
  if (preset.id === "banner_ideas") {
    return {
      prompt,
      aspect_ratio: aspectRatio,
      batch_size: Math.max(1, Math.min(preset.maxImages, count)),
      language: "en",
      ...(referenceUrls.length ? { image_urls: referenceUrls.slice(0, 10) } : {}),
    };
  }
  return {
    prompt,
    aspect_ratio: aspectRatio,
    resolution: "2k",
    quality: "high",
    enhance_prompt: false,
    ...(preset.usesProduct && referenceUrls.length ? { image_urls: referenceUrls.slice(0, 1) } : {}),
  };
}
