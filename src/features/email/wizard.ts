export const WIZARD_GOALS = [
  { value: "sale", label: "Sale or promotion" },
  { value: "new_arrivals", label: "New arrivals" },
  { value: "product_launch", label: "Product launch" },
  { value: "restock", label: "Back in stock" },
  { value: "newsletter", label: "Newsletter or story" },
  { value: "custom", label: "Something else" },
] as const;

export const WIZARD_TONES = [
  { value: "friendly", label: "Friendly" },
  { value: "premium", label: "Premium" },
  { value: "playful", label: "Playful" },
  { value: "minimal", label: "Minimal" },
] as const;

export type WizardGoal = (typeof WIZARD_GOALS)[number]["value"];
export type WizardTone = (typeof WIZARD_TONES)[number]["value"];

export const MAX_WIZARD_PRODUCTS = 4;
export const MAX_WIZARD_IMAGES = 2;

export interface WizardInput {
  goal: WizardGoal;
  brief: string;
  tone: WizardTone;
  productHandles: string[];
  collectionHandle: string | null;
  discountCode: string | null;
  /** AI images to generate with Higgsfield (0 for none). */
  images: number;
}

const HANDLE = /^[a-z0-9][a-z0-9-]{0,99}$/;

export function normalizeWizardInput(raw: unknown): WizardInput {
  const r = (raw ?? {}) as Record<string, unknown>;
  const goal = WIZARD_GOALS.find((g) => g.value === r.goal)?.value ?? "custom";
  const tone =
    WIZARD_TONES.find((t) => t.value === r.tone)?.value ?? "friendly";
  const handles = Array.isArray(r.productHandles)
    ? [
        ...new Set(
          r.productHandles.filter(
            (h): h is string => typeof h === "string" && HANDLE.test(h)
          )
        ),
      ]
    : [];
  const collection =
    typeof r.collectionHandle === "string" && HANDLE.test(r.collectionHandle)
      ? r.collectionHandle
      : null;
  const code =
    typeof r.discountCode === "string"
      ? r.discountCode.trim().slice(0, 50)
      : "";
  const images = Math.round(Number(r.images));
  return {
    goal,
    brief: typeof r.brief === "string" ? r.brief.trim().slice(0, 1500) : "",
    tone,
    productHandles: handles.slice(0, MAX_WIZARD_PRODUCTS),
    collectionHandle: collection,
    discountCode: code || null,
    images: Number.isFinite(images)
      ? Math.max(0, Math.min(MAX_WIZARD_IMAGES, images))
      : 1,
  };
}
