import "server-only";

import { getAdminDb } from "@/lib/firebase/admin";
import { formatMoney } from "@/lib/money";
import {
  DEFAULT_WIZARD_MODEL,
  OpenRouterError,
  complete,
  openRouterModel,
} from "@/lib/openrouter/client";
import {
  isHiggsfieldConfigured,
  HiggsfieldError,
} from "@/lib/higgsfield/client";
import { isStorageConfigured } from "@/lib/storage/server";
import { stripHtml } from "@/features/products/sanitize-html";
import { priceRange } from "@/features/products/variants";
import type { Product } from "@/features/products/types";
import {
  getProductByHandle,
  listCollections,
  listProducts,
} from "@/features/products/server/storefront";
import { getStoreSettings } from "@/features/settings/server/loaders";
import { getDiscountByCode } from "@/features/discounts/server/repo";
import { discountStatus } from "@/features/discounts/validate";
import {
  AiBudgetError,
  reserveAiSpend,
  settleAiSpend,
} from "@/features/ai-images/server/jobs";
import {
  prepareAiImage,
  startAiImageJob,
} from "@/features/ai-images/server/start";
import { newBlock } from "@/features/email/blocks";
import { normalizeEmailDesign } from "@/features/email/normalize";
import type { EmailBlock, EmailDesign } from "@/features/email/types";
import type { WizardInput } from "@/features/email/wizard";
import { WIZARD_GOALS, WIZARD_TONES } from "@/features/email/wizard";
import { themeBrandSettings } from "@/features/email/server/context";
import {
  campaignsCol,
  createCampaign,
  listCampaignSummaries,
} from "@/features/email/server/repo";

// Comfortably above one Opus 5.5 call at these token limits (more for another model, whose price is
// unknown); settled to the real cost afterwards.
const DEFAULT_RESERVE_USD = 0.3;
const CUSTOM_MODEL_RESERVE_USD = 1;
// Rejections OpenRouter doesn't bill for (bad request, key, credits, forbidden, unknown model).
const UNBILLED_STATUSES = new Set([400, 401, 402, 403, 404, 422]);
const MAX_OUTPUT_TOKENS = 6000;

function wizardsCol() {
  return getAdminDb().collection("emailWizards");
}

export class WizardError extends Error {}

interface StoreContext {
  storeName: string;
  currency: string;
  products: Product[];
  collections: { handle: string; title: string }[];
  discount: { code: string; summary: string } | null;
  recentSubjects: string[];
}

async function gatherContext(input: WizardInput): Promise<StoreContext> {
  const [store, collections, recent] = await Promise.all([
    getStoreSettings(),
    listCollections(),
    listCampaignSummaries().catch(() => []),
  ]);
  let products: Product[] = [];
  if (input.productHandles.length > 0) {
    products = (
      await Promise.all(input.productHandles.map((h) => getProductByHandle(h)))
    ).filter((p): p is Product => p !== null);
  } else if (input.collectionHandle) {
    products = (
      await listProducts({ collection: input.collectionHandle, pageSize: 6 })
    ).products;
  }
  if (products.length === 0)
    products = (await listProducts({ sort: "best-selling", pageSize: 6 }))
      .products;

  let discount: StoreContext["discount"] = null;
  if (input.discountCode) {
    const d = await getDiscountByCode(input.discountCode);
    if (!d || discountStatus(d) !== "active")
      throw new WizardError(
        `The discount code ${input.discountCode} isn't active.`
      );
    const amount =
      d.valueType === "percentage"
        ? `${d.value}% off`
        : `${formatMoney(d.value, store.currencyCode)} off`;
    const scope =
      d.appliesTo.type === "all" ? "the whole order" : "selected products";
    discount = {
      code: d.code,
      summary: `${amount} ${scope}${d.endsAt ? `, ends ${d.endsAt.slice(0, 10)}` : ""}`,
    };
  }
  return {
    storeName: store.name,
    currency: store.currencyCode,
    products,
    collections: collections
      .slice(0, 30)
      .map((c) => ({ handle: c.handle, title: c.title })),
    discount,
    recentSubjects: recent
      .slice(0, 5)
      .map((c) => c.subject)
      .filter(Boolean),
  };
}

const SYSTEM_PROMPT = `You are an expert ecommerce email marketer writing a single marketing email for a store.
Write in clear, warm, concrete language; no clichés, no exclamation-mark spam, no made-up facts, prices or claims
(only use the product details given). Keep it short and scannable: a strong subject (max 60 characters), preview
text (max 90 characters), one headline, one or two short paragraphs, products, and one clear call to action.
You may personalise with {{first_name | there}} (the part after "|" is the fallback).

Answer with ONE JSON object and nothing else:
{
  "name": "internal campaign name",
  "subject": "...",
  "previewText": "...",
  "blocks": [ ...blocks in order... ]
}
Allowed blocks (the logo header, social links and legal footer are added automatically, don't include them):
- {"type":"heading","text":"...","size":"large"|"medium"|"small","align":"left"|"center"}
- {"type":"text","text":"Markdown: paragraphs, **bold**, *italic*, [links](/collections/all)","align":"left"|"center"}
- {"type":"image","alt":"...","prompt":"a detailed photographic image prompt (no text in the image)","productHandle":"optional handle of a listed product to feature","aspect":"16:9"|"3:2"|"1:1"}
- {"type":"products","source":"manual","handles":["listed product handles"],"columns":"1"|"2","buttonLabel":"..."}
- {"type":"products","source":"collection","collection":"listed collection handle","count":2-4,"columns":"2","buttonLabel":"..."}
- {"type":"products","source":"best_sellers","count":2-4,"columns":"2","buttonLabel":"..."}
- {"type":"discount","title":"...","buttonLabel":"..."} (only when a discount code is provided)
- {"type":"button","label":"...","link":"/collections/<listed handle>" | "/products/<listed handle>" | "/collections/all"}
- {"type":"divider"} or {"type":"spacer"}
Use only handles that appear in the store details. Use exactly the number of image blocks requested (0 means none).`;

function describeProduct(p: Product, currency: string): string {
  const { min, max } = priceRange(p);
  const price =
    min === max
      ? formatMoney(min, currency)
      : `${formatMoney(min, currency)}–${formatMoney(max, currency)}`;
  const compare = p.variants.find(
    (v) => v.compareAtPrice && v.compareAtPrice > v.price
  );
  const sale = compare
    ? ` (was ${formatMoney(compare.compareAtPrice!, currency)})`
    : "";
  const description = stripHtml(p.descriptionHtml)
    .replace(/\s+/g, " ")
    .slice(0, 280);
  return `- ${p.title} (handle: ${p.handle}) ${price}${sale}${p.productType ? `, ${p.productType}` : ""}${description ? `. ${description}` : ""}`;
}

function userPrompt(
  input: WizardInput,
  ctx: StoreContext,
  images: number
): string {
  const goal =
    WIZARD_GOALS.find((g) => g.value === input.goal)?.label ?? input.goal;
  const tone =
    WIZARD_TONES.find((t) => t.value === input.tone)?.label ?? input.tone;
  return [
    `Store: ${ctx.storeName} (prices in ${ctx.currency})`,
    `Email goal: ${goal}`,
    `Tone: ${tone}`,
    input.brief
      ? `Brief from the store owner: ${input.brief}`
      : "No extra brief.",
    ctx.discount
      ? `Discount code to feature: ${ctx.discount.code}, ${ctx.discount.summary}.`
      : "No discount code.",
    `Image blocks to include: ${images}`,
    input.collectionHandle ? `Focus collection: ${input.collectionHandle}` : "",
    "Products to feature (use these handles):",
    ...ctx.products.map((p) => describeProduct(p, ctx.currency)),
    "Collections:",
    ...ctx.collections.map((c) => `- ${c.title} (handle: ${c.handle})`),
    ctx.recentSubjects.length
      ? `Recent subjects (don't repeat them): ${ctx.recentSubjects.join(" | ")}`
      : "",
  ]
    .filter(Boolean)
    .join("\n");
}

function parseJson(text: string): Record<string, unknown> {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start)
    throw new WizardError("The AI's answer couldn't be read. Try again.");
  try {
    return JSON.parse(text.slice(start, end + 1)) as Record<string, unknown>;
  } catch {
    throw new WizardError("The AI's answer couldn't be read. Try again.");
  }
}

const str = (v: unknown, max: number) =>
  typeof v === "string" ? v.trim().slice(0, max) : "";
const pick = <T extends string>(
  v: unknown,
  allowed: readonly T[],
  fallback: T
): T => (allowed.includes(v as T) ? (v as T) : fallback);

interface PlannedImage {
  blockId: string;
  prompt: string;
  productHandle: string | null;
  aspect: string;
}

/** Turns the AI's blocks into editor blocks, keeping only known types, handles and store links. */
function buildBlocks(
  raw: unknown,
  ctx: StoreContext,
  images: number,
  discountCode: string | null
) {
  const productHandles = new Set(ctx.products.map((p) => p.handle));
  const collectionHandles = new Set(ctx.collections.map((c) => c.handle));
  const link = (v: unknown) => {
    const l = str(v, 200);
    const m = /^\/(collections|products)\/([a-z0-9-]+)$/.exec(l);
    if (l === "/collections/all" || l === "/") return l;
    if (
      m &&
      (m[1] === "collections" ? collectionHandles : productHandles).has(m[2])
    )
      return l;
    return "/collections/all";
  };
  const allowedLink = (target: string) => {
    if (target === "/" || target === "/collections/all") return true;
    const m = /^\/(collections|products)\/([a-z0-9-]+)$/.exec(target);
    return Boolean(
      m &&
      (m[1] === "collections" ? collectionHandles : productHandles).has(m[2])
    );
  };
  // Markdown links outside the store become plain text, and bare URLs are dropped, so store data
  // (product descriptions) can't smuggle external links into the email through the model.
  const safeMarkdown = (text: string) =>
    text
      .replace(
        /\[([^\]]*)\]\(([^)]*)\)/g,
        (_, label: string, target: string) =>
          allowedLink(target.trim()) ? `[${label}](${target.trim()})` : label
      )
      .replace(/(?<!\]\()\b(?:https?:\/\/|www\.|mailto:|tel:)\S+/gi, "");
  const blocks: EmailBlock[] = [newBlock("header")];
  const planned: PlannedImage[] = [];
  for (const b of Array.isArray(raw) ? raw.slice(0, 20) : []) {
    const r = (b ?? {}) as Record<string, unknown>;
    switch (r.type) {
      case "heading":
        if (str(r.text, 200)) {
          blocks.push(
            newBlock("heading", {
              text: safeMarkdown(str(r.text, 200)),
              size: pick(
                r.size,
                ["large", "medium", "small"] as const,
                "large"
              ),
              align: pick(r.align, ["left", "center"] as const, "center"),
            })
          );
        }
        break;
      case "text":
        if (str(r.text, 3000)) {
          blocks.push(
            newBlock("text", {
              text: safeMarkdown(str(r.text, 3000)),
              align: pick(r.align, ["left", "center"] as const, "left"),
            })
          );
        }
        break;
      case "image": {
        if (planned.length >= images || !str(r.prompt, 10)) break;
        const block = newBlock("image", { alt: str(r.alt, 200) });
        const handle = str(r.productHandle, 100);
        planned.push({
          blockId: block.id,
          prompt: str(r.prompt, 1500),
          productHandle: productHandles.has(handle) ? handle : null,
          aspect: pick(r.aspect, ["16:9", "3:2", "1:1"] as const, "16:9"),
        });
        blocks.push(block);
        break;
      }
      case "products": {
        const source = pick(
          r.source,
          ["manual", "collection", "best_sellers"] as const,
          "best_sellers"
        );
        const columns = pick(r.columns, ["1", "2"] as const, "2");
        const buttonLabel = str(r.buttonLabel, 40) || "Shop now";
        if (source === "manual") {
          const handles = (Array.isArray(r.handles) ? r.handles : [])
            .map((h) => str(h, 100))
            .filter((h) => productHandles.has(h))
            .slice(0, 4);
          if (handles.length === 0) break;
          const settings: Record<string, string | number> = {
            source,
            count: handles.length,
            columns,
            button_label: buttonLabel,
          };
          handles.forEach((h, i) => (settings[`product_${i + 1}`] = h));
          blocks.push(newBlock("products", settings));
        } else if (source === "collection") {
          const collection = str(r.collection, 100);
          if (!collectionHandles.has(collection)) break;
          blocks.push(
            newBlock("products", {
              source,
              collection,
              count: Math.max(2, Math.min(4, Number(r.count) || 4)),
              columns,
              button_label: buttonLabel,
            })
          );
        } else {
          blocks.push(
            newBlock("products", {
              source,
              count: Math.max(2, Math.min(4, Number(r.count) || 4)),
              columns,
              button_label: buttonLabel,
            })
          );
        }
        break;
      }
      case "discount":
        if (discountCode) {
          blocks.push(
            newBlock("discount", {
              code: discountCode,
              title: str(r.title, 80) || "Your exclusive code",
              button_label: str(r.buttonLabel, 40) || "Apply at checkout",
            })
          );
        }
        break;
      case "button":
        if (str(r.label, 40))
          blocks.push(
            newBlock("button", { label: str(r.label, 40), link: link(r.link) })
          );
        break;
      case "divider":
        blocks.push(newBlock("divider"));
        break;
      case "spacer":
        blocks.push(newBlock("spacer"));
        break;
    }
  }
  if (discountCode && !blocks.some((b) => b.type === "discount")) {
    blocks.push(newBlock("discount", { code: discountCode }));
  }
  if (!blocks.some((b) => b.type === "button"))
    blocks.push(
      newBlock("button", { label: "Shop now", link: "/collections/all" })
    );
  blocks.push(newBlock("social"));
  return { blocks, planned };
}

export interface WizardImageJob {
  blockId: string;
  jobId: string | null;
  error: string | null;
}

export interface WizardStart {
  wizardId: string;
  jobs: WizardImageJob[];
  notes: string[];
}

/**
 * Writes the campaign with the store's OpenRouter model and starts its images on Higgsfield. The
 * writing cost is reserved against the AI budget first (with the wizard record) and settled to what
 * OpenRouter charged. The draft and image jobs are kept in `emailWizards/{id}` until finishEmailWizard.
 */
export async function startEmailWizard(
  input: WizardInput,
  createdBy: string
): Promise<WizardStart> {
  const notes: string[] = [];
  const canImage =
    input.images > 0 &&
    isHiggsfieldConfigured() &&
    (await isStorageConfigured());
  if (input.images > 0 && !canImage)
    notes.push(
      "Images were skipped: Higgsfield and Firebase Storage need to be set up."
    );
  const images = canImage ? input.images : 0;
  const ctx = await gatherContext(input);
  if (ctx.products.length === 0)
    throw new WizardError("Add some products to the store first.");

  const ref = wizardsCol().doc();
  const reserve =
    openRouterModel() === DEFAULT_WIZARD_MODEL
      ? DEFAULT_RESERVE_USD
      : CUSTOM_MODEL_RESERVE_USD;
  const month = await reserveAiSpend(reserve, (tx, spendMonth) =>
    tx.create(ref, {
      status: "writing",
      input,
      createdBy,
      spendMonth,
      createdAt: new Date().toISOString(),
    })
  );
  const fail = (err: unknown) =>
    ref
      .update({
        status: "failed",
        error:
          err instanceof Error ? err.message.slice(0, 300) : "Writing failed",
      })
      .catch(() => {});
  let out: Record<string, unknown>;
  try {
    let result;
    try {
      result = await complete({
        system: SYSTEM_PROMPT,
        user: userPrompt(input, ctx, images),
        maxTokens: MAX_OUTPUT_TOKENS,
      });
    } catch (err) {
      // An unbilled rejection is refunded; a timeout or 5xx may still have been charged, so it's kept.
      if (
        err instanceof OpenRouterError &&
        err.status !== null &&
        UNBILLED_STATUSES.has(err.status)
      ) {
        await settleAiSpend(month, reserve, 0).catch(() => {});
      }
      throw err;
    }
    // Bookkeeping only: a failed settle keeps the (larger) reservation rather than losing the result.
    await settleAiSpend(month, reserve, result.costUsd ?? reserve).catch(
      (err) => console.error("[wizard] couldn't settle AI spend", err)
    );
    out = parseJson(result.text);
  } catch (err) {
    await fail(err);
    throw err;
  }

  const { blocks, planned } = buildBlocks(
    out.blocks,
    ctx,
    images,
    ctx.discount?.code ?? null
  );
  const design: EmailDesign = normalizeEmailDesign({
    settings: await themeBrandSettings(),
    blocks,
  });
  const draft = {
    name:
      str(out.name, 120) ||
      `Email Wizard: ${WIZARD_GOALS.find((g) => g.value === input.goal)?.label ?? "Campaign"}`,
    subject: str(out.subject, 200),
    previewText: str(out.previewText, 200),
    design,
  };

  const jobs: WizardImageJob[] = [];
  for (const image of planned) {
    try {
      const prepared = await prepareAiImage({
        preset: image.productHandle ? "product_scene" : "from_scratch",
        prompt: image.prompt,
        productHandle: image.productHandle ?? undefined,
        aspectRatio: image.aspect,
      });
      if ("error" in prepared) throw new Error(prepared.error);
      const { jobId, failed } = await startAiImageJob(prepared, {
        campaignId: null,
        createdBy,
      });
      jobs.push({
        blockId: image.blockId,
        jobId: failed ? null : jobId,
        error: failed,
      });
    } catch (err) {
      const message =
        err instanceof AiBudgetError || err instanceof HiggsfieldError
          ? err.message
          : "Couldn't start the image.";
      jobs.push({ blockId: image.blockId, jobId: null, error: message });
      if (err instanceof AiBudgetError) break;
    }
  }
  await ref.update({ status: "images", draft, jobs });
  return { wizardId: ref.id, jobs, notes };
}

/** The caller's latest run from the last day that wrote an email but never became a campaign. */
export async function unfinishedWizard(
  createdBy: string
): Promise<{ wizardId: string; name: string; jobIds: string[] } | null> {
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const snap = await wizardsCol()
    .where("createdBy", "==", createdBy)
    .limit(50)
    .get();
  const doc = snap.docs
    .filter(
      (d) =>
        d.get("status") === "images" &&
        String(d.get("createdAt") ?? "") >= since
    )
    .sort((a, b) =>
      String(b.get("createdAt")).localeCompare(String(a.get("createdAt")))
    )[0];
  if (!doc) return null;
  const jobs = (doc.get("jobs") as WizardImageJob[] | undefined) ?? [];
  return {
    wizardId: doc.id,
    name: String(
      (doc.get("draft") as { name?: string } | undefined)?.name ??
        "Email Wizard draft"
    ),
    jobIds: jobs.map((j) => j.jobId).filter((id): id is string => Boolean(id)),
  };
}

/**
 * Creates the campaign from a wizard: finished images go into their blocks, image blocks whose
 * image didn't finish are left out. Idempotent: the campaign id is the wizard id.
 */
export async function finishEmailWizard(
  wizardId: string,
  createdBy: string
): Promise<{ campaignId: string; notes: string[] }> {
  const snap = await wizardsCol().doc(wizardId).get();
  if (!snap.exists || snap.get("createdBy") !== createdBy)
    throw new WizardError("This Email Wizard run wasn't found.");
  if ((await campaignsCol().doc(wizardId).get()).exists)
    return { campaignId: wizardId, notes: [] };
  const draft = snap.get("draft") as
    | {
        name: string;
        subject: string;
        previewText: string;
        design: EmailDesign;
      }
    | undefined;
  if (!draft) throw new WizardError("The email isn't written yet.");
  const jobs = (snap.get("jobs") as WizardImageJob[] | undefined) ?? [];

  const db = getAdminDb();
  const jobDocs = jobs.filter((j) => j.jobId).length
    ? await db.getAll(
        ...jobs
          .filter((j) => j.jobId)
          .map((j) => db.collection("aiImageJobs").doc(j.jobId!))
      )
    : [];
  const images = new Map<string, string>();
  for (const doc of jobDocs) {
    const job = jobs.find((j) => j.jobId === doc.id);
    const src = (doc.get("outputs") as { src?: string }[] | undefined)?.[0]
      ?.src;
    if (job && doc.get("status") === "completed" && src)
      images.set(job.blockId, src);
  }
  // Only images that started; ones that couldn't start are already reported by the dialog.
  const missing = jobs.filter((j) => j.jobId && !images.has(j.blockId)).length;
  const blocks = draft.design.blocks
    .filter((b) => b.type !== "image" || images.has(b.id))
    .map((b) =>
      images.has(b.id)
        ? { ...b, settings: { ...b.settings, image: images.get(b.id)! } }
        : b
    );
  const notes = missing
    ? [
        `${missing} image${missing > 1 ? "s" : ""} didn't finish in time, so ${missing > 1 ? "they were" : "it was"} left out. Anything still generating lands in Content → Files.`,
      ]
    : [];

  try {
    await createCampaign({
      id: wizardId,
      name: draft.name,
      subject: draft.subject,
      previewText: draft.previewText,
      design: { ...draft.design, blocks },
      createdBy,
    });
  } catch (err) {
    // ALREADY_EXISTS: a double click finished it already.
    if ((err as { code?: number }).code !== 6) throw err;
  }
  await snap.ref.update({ status: "done", campaignId: wizardId });
  return { campaignId: wizardId, notes };
}
