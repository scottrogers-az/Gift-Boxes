"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, NativeSelect } from "@/features/settings/components/form-kit";
import {
  MAX_WIZARD_IMAGES,
  MAX_WIZARD_PRODUCTS,
  WIZARD_GOALS,
  WIZARD_TONES,
  type WizardGoal,
  type WizardTone,
} from "@/features/email/wizard";
import {
  emailWizardSetupAction,
  finishEmailWizardAction,
  startEmailWizardAction,
  type WizardSetup,
} from "@/features/email/server/wizard-actions";
import { pollAiImageAction } from "@/features/ai-images/server/actions";

// Images normally take under two minutes; past this the campaign is created without the stragglers.
const IMAGE_WAIT_MS = 4 * 60 * 1000;
const POLL_MS = 5000;

type Step =
  | { kind: "form" }
  | { kind: "writing" }
  | { kind: "images"; done: number; total: number }
  | { kind: "finishing" };

export function EmailWizardButton() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [setup, setSetup] = useState<WizardSetup | null>(null);
  const [step, setStep] = useState<Step>({ kind: "form" });
  const [error, setError] = useState("");
  const [goal, setGoal] = useState<WizardGoal>("sale");
  const [tone, setTone] = useState<WizardTone>("friendly");
  const [brief, setBrief] = useState("");
  const [products, setProducts] = useState<string[]>([]);
  const [collection, setCollection] = useState("");
  const [discount, setDiscount] = useState("");
  const [images, setImages] = useState(1);
  const cancelled = useRef(false);

  const [loadAttempt, setLoadAttempt] = useState(0);
  useEffect(() => {
    if (!open || setup) return;
    let stale = false;
    setError("");
    // A failed request (network, a deploy that replaced this page's code) must not leave "Loading…" up.
    const timeout = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error("timeout")), 30_000)
    );
    Promise.race([emailWizardSetupAction(), timeout])
      .then((res) => {
        if (stale) return;
        if (res.ok) {
          setSetup(res.setup);
          if (!res.setup.images) setImages(0);
        } else setError(res.error);
      })
      .catch(() => {
        if (!stale)
          setError(
            "Couldn't load the Email Wizard. Refresh the page and try again."
          );
      });
    return () => {
      stale = true;
    };
  }, [open, setup, loadAttempt]);

  useEffect(() => {
    cancelled.current = false;
    return () => {
      cancelled.current = true;
    };
  }, []);

  const busy = step.kind !== "form";

  async function waitForImages(jobIds: string[]) {
    const pending = new Set(jobIds);
    const deadline = Date.now() + IMAGE_WAIT_MS;
    setStep({ kind: "images", done: 0, total: jobIds.length });
    while (pending.size > 0 && Date.now() < deadline && !cancelled.current) {
      await new Promise((r) => setTimeout(r, POLL_MS));
      for (const id of [...pending]) {
        const res = await pollAiImageAction(id);
        if (
          res.ok &&
          ["completed", "failed", "rejected"].includes(res.job.status)
        )
          pending.delete(id);
      }
      setStep({
        kind: "images",
        done: jobIds.length - pending.size,
        total: jobIds.length,
      });
    }
  }

  function failed(message: string) {
    setError(message);
    setStep({ kind: "form" });
  }

  // Images that are still generating, then the campaign (also used to finish an interrupted run).
  async function complete(
    wizardId: string,
    jobIds: string[],
    earlierNotes: string[]
  ) {
    if (jobIds.length > 0) await waitForImages(jobIds);
    if (cancelled.current) return;
    setStep({ kind: "finishing" });
    const finished = await finishEmailWizardAction(wizardId);
    if (!finished.ok) return failed(finished.error);
    const allNotes = [...earlierNotes, ...finished.notes];
    if (allNotes.length)
      sessionStorage.setItem(
        `wizard-notes:${finished.campaignId}`,
        JSON.stringify(allNotes)
      );
    router.push(`/admin/marketing/campaigns/${finished.campaignId}/edit`);
  }

  async function resume(wizardId: string, jobIds: string[]) {
    setError("");
    try {
      await complete(wizardId, jobIds, []);
    } catch {
      failed(
        "Lost the connection while finishing. Open the Email Wizard again to finish this email."
      );
    }
  }

  async function run() {
    try {
      await runWizard();
    } catch {
      failed(
        "Lost the connection to the store. If the email was already written, open the Email Wizard again to finish it."
      );
    }
  }

  async function runWizard() {
    setError("");
    setStep({ kind: "writing" });
    const started = await startEmailWizardAction({
      goal,
      tone,
      brief,
      productHandles: products,
      collectionHandle: collection || null,
      discountCode: discount || null,
      images,
    });
    if (!started.ok) {
      setError(started.error);
      setStep({ kind: "form" });
      return;
    }
    const jobIds = started.jobs
      .map((j) => j.jobId)
      .filter((id): id is string => Boolean(id));
    const failedToStart = started.jobs
      .filter((j) => j.error)
      .map((j) => `An image couldn't start: ${j.error}`);
    await complete(started.wizardId, jobIds, [
      ...started.notes,
      ...failedToStart,
    ]);
  }

  function toggleProduct(handle: string) {
    setProducts((prev) =>
      prev.includes(handle)
        ? prev.filter((h) => h !== handle)
        : prev.length < MAX_WIZARD_PRODUCTS
          ? [...prev, handle]
          : prev
    );
  }

  return (
    <>
      <Button
        variant="outline"
        className="gap-1.5"
        onClick={() => setOpen(true)}
      >
        <Sparkles className="size-4" />
        Email Wizard
      </Button>
      <Dialog open={open} onOpenChange={(next) => !busy && setOpen(next)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Email Wizard</DialogTitle>
            <DialogDescription>
              Describe the email and AI writes it from your store&apos;s
              products, with images. You review and edit the draft before
              anything is sent.
            </DialogDescription>
          </DialogHeader>

          {error && (
            <p
              role="alert"
              className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800 dark:bg-red-950 dark:text-red-200"
            >
              {error}
            </p>
          )}

          {!setup ? (
            error ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setLoadAttempt((n) => n + 1)}
              >
                Try again
              </Button>
            ) : (
              <p className="text-muted-foreground text-sm">Loading…</p>
            )
          ) : !setup.ready ? (
            <p className="text-muted-foreground text-sm">{setup.problem}</p>
          ) : busy ? (
            <div className="flex items-center gap-3 py-8 text-sm">
              <Loader2 className="size-5 animate-spin" />
              <span>
                {step.kind === "writing" &&
                  "Writing the copy and planning the layout… (about a minute)"}
                {step.kind === "images" &&
                  `Generating images with Higgsfield… ${step.done} of ${step.total} done`}
                {step.kind === "finishing" && "Putting the email together…"}
              </span>
            </div>
          ) : (
            <div className="space-y-4">
              {setup.unfinished && (
                <div className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2 text-sm">
                  <span>
                    &ldquo;{setup.unfinished.name}&rdquo; was written but not
                    finished.
                  </span>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      resume(
                        setup.unfinished!.wizardId,
                        setup.unfinished!.jobIds
                      )
                    }
                  >
                    Finish it
                  </Button>
                </div>
              )}
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="What's it for?">
                  {(id) => (
                    <NativeSelect
                      id={id}
                      value={goal}
                      options={[...WIZARD_GOALS]}
                      onChange={(e) => setGoal(e.target.value as WizardGoal)}
                    />
                  )}
                </Field>
                <Field label="Tone">
                  {(id) => (
                    <NativeSelect
                      id={id}
                      value={tone}
                      options={[...WIZARD_TONES]}
                      onChange={(e) => setTone(e.target.value as WizardTone)}
                    />
                  )}
                </Field>
              </div>
              <Field
                label="Brief (optional)"
                hint="Anything the email should say: the occasion, dates, what's special."
              >
                {(id) => (
                  <Textarea
                    id={id}
                    rows={3}
                    maxLength={1500}
                    value={brief}
                    onChange={(e) => setBrief(e.target.value)}
                    placeholder="Winter sale on all insulated bottles, ends Sunday. Mention free shipping over $50."
                  />
                )}
              </Field>
              <Field label="Collection (optional)">
                {(id) => (
                  <NativeSelect
                    id={id}
                    value={collection}
                    options={[
                      { value: "", label: "None" },
                      ...setup.collections,
                    ]}
                    onChange={(e) => setCollection(e.target.value)}
                  />
                )}
              </Field>
              <div className="space-y-1.5">
                <p className="text-[13px] font-medium">
                  Products to feature (optional, up to {MAX_WIZARD_PRODUCTS})
                </p>
                <p className="text-muted-foreground text-xs">
                  Leave empty to use your best sellers
                  {collection ? " from the collection" : ""}.
                </p>
                <div className="max-h-36 overflow-y-auto rounded-lg border p-2">
                  {setup.products.map((p) => (
                    <label
                      key={p.value}
                      className="flex items-center gap-2 py-0.5 text-sm"
                    >
                      <input
                        type="checkbox"
                        checked={products.includes(p.value)}
                        onChange={() => toggleProduct(p.value)}
                      />
                      {p.label}
                    </label>
                  ))}
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field
                  label="Discount code (optional)"
                  hint="Active codes from Discounts."
                >
                  {(id) => (
                    <NativeSelect
                      id={id}
                      value={discount}
                      options={[
                        { value: "", label: "None" },
                        ...setup.discounts,
                      ]}
                      onChange={(e) => setDiscount(e.target.value)}
                    />
                  )}
                </Field>
                <Field
                  label="AI images"
                  hint={
                    setup.images
                      ? "Generated with Higgsfield; counts toward your AI budget."
                      : "Set up Higgsfield and Storage to add images."
                  }
                >
                  {(id) => (
                    <NativeSelect
                      id={id}
                      value={String(images)}
                      disabled={!setup.images}
                      options={Array.from(
                        { length: MAX_WIZARD_IMAGES + 1 },
                        (_, n) => ({
                          value: String(n),
                          label: n === 0 ? "None" : `${n}`,
                        })
                      )}
                      onChange={(e) => setImages(Number(e.target.value))}
                    />
                  )}
                </Field>
              </div>
              <div className="flex items-center justify-between gap-3 pt-2">
                <p className="text-muted-foreground text-xs">
                  Writing uses {setup.model} on your OpenRouter account.
                </p>
                <Button onClick={run} className="gap-1.5">
                  <Sparkles className="size-4" />
                  Write my email
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
