"use server";

import { isAdminConfigured } from "@/lib/firebase/admin";
import {
  isOpenRouterConfigured,
  openRouterModel,
  OpenRouterError,
} from "@/lib/openrouter/client";
import { isHiggsfieldConfigured } from "@/lib/higgsfield/client";
import { isStorageConfigured } from "@/lib/storage/server";
import { requirePermission } from "@/features/staff/server/access";
import {
  actionError,
  type ActionResult,
} from "@/features/settings/action-result";
import {
  listCollections,
  listProducts,
} from "@/features/products/server/storefront";
import { listDiscounts } from "@/features/discounts/server/repo";
import { discountStatus } from "@/features/discounts/validate";
import { AiBudgetError } from "@/features/ai-images/server/jobs";
import { normalizeWizardInput } from "@/features/email/wizard";
import {
  WizardError,
  finishEmailWizard,
  startEmailWizard,
  unfinishedWizard,
  type WizardStart,
} from "@/features/email/server/wizard";

export interface WizardOption {
  value: string;
  label: string;
}

export interface WizardSetup {
  ready: boolean;
  /** Why the wizard can't run, when it can't. */
  problem: string | null;
  images: boolean;
  model: string;
  /** A run from the last day that was interrupted before it became a campaign. */
  unfinished: { wizardId: string; name: string; jobIds: string[] } | null;
  products: WizardOption[];
  collections: WizardOption[];
  discounts: WizardOption[];
}

export async function emailWizardSetupAction(): Promise<
  ActionResult<{ setup: WizardSetup }>
> {
  const access = await requirePermission("marketing");
  const problem = !isAdminConfigured()
    ? "Firebase Admin isn't configured."
    : !isOpenRouterConfigured()
      ? "Add OPENROUTER_API_KEY (openrouter.ai → Keys) to use the Email Wizard."
      : null;
  try {
    const [images, products, collections, discounts, unfinished] = problem
      ? [false, { products: [] }, [], [], null]
      : await Promise.all([
          isHiggsfieldConfigured()
            ? isStorageConfigured()
            : Promise.resolve(false),
          listProducts({ sort: "title-asc", pageSize: 250 }),
          listCollections(),
          listDiscounts(),
          unfinishedWizard(access.uid).catch(() => null),
        ]);
    return {
      ok: true,
      setup: {
        ready: !problem,
        problem,
        images,
        model: openRouterModel(),
        unfinished,
        products: products.products.map((p) => ({
          value: p.handle,
          label: p.title,
        })),
        collections: collections.map((c) => ({
          value: c.handle,
          label: c.title,
        })),
        discounts: discounts
          .filter((d) => discountStatus(d) === "active")
          .map((d) => ({ value: d.code, label: `${d.code} · ${d.title}` })),
      },
    };
  } catch (err) {
    return actionError(err, "Couldn't load the Email Wizard.");
  }
}

function describe(
  err: unknown,
  fallback: string
): { ok: false; error: string } {
  if (
    err instanceof WizardError ||
    err instanceof OpenRouterError ||
    err instanceof AiBudgetError
  )
    return { ok: false, error: err.message };
  return actionError(err, fallback);
}

export async function startEmailWizardAction(
  raw: unknown
): Promise<ActionResult<WizardStart>> {
  const access = await requirePermission("marketing");
  if (!isAdminConfigured() || !isOpenRouterConfigured())
    return { ok: false, error: "The Email Wizard isn't set up." };
  try {
    return {
      ok: true,
      ...(await startEmailWizard(normalizeWizardInput(raw), access.uid)),
    };
  } catch (err) {
    return describe(
      err,
      "The Email Wizard couldn't write this email. Try again."
    );
  }
}

export async function finishEmailWizardAction(
  wizardId: unknown
): Promise<ActionResult<{ campaignId: string; notes: string[] }>> {
  const access = await requirePermission("marketing");
  if (typeof wizardId !== "string" || !/^[A-Za-z0-9]{1,64}$/.test(wizardId))
    return { ok: false, error: "Email Wizard run not found." };
  try {
    return { ok: true, ...(await finishEmailWizard(wizardId, access.uid)) };
  } catch (err) {
    return describe(err, "Couldn't create the campaign.");
  }
}
