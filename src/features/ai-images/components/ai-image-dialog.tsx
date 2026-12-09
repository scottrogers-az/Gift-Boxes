"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AI_ASPECT_RATIOS, AI_PRESETS, findPreset, type AiPresetId } from "@/features/ai-images/presets";
import {
  aiImageStatusAction,
  estimateAiImageAction,
  generateAiImageAction,
  pollAiImageAction,
} from "@/features/ai-images/server/actions";

const POLL_MS = 4_000;
const POLL_LIMIT_MS = 10 * 60 * 1000;

type AiStatus = { configured: boolean; storage: boolean; background: boolean };
// One check per editor session, not one per image block selected.
let statusCache: Promise<AiStatus | null> | null = null;
const selectClass = "h-9 w-full rounded-lg border border-input bg-transparent px-2 text-sm";

type Step = { kind: "form" } | { kind: "confirm"; usd: number; note: string | null } | { kind: "working"; jobId: string } | { kind: "done"; images: string[] };

export function GenerateImageButton({
  campaignId,
  products,
  onPick,
}: {
  campaignId: string;
  products: { handle: string; title: string }[];
  onPick: (src: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<AiStatus | null>(null);

  useEffect(() => {
    statusCache ??= aiImageStatusAction().then((res) => (res.ok ? res : null));
    statusCache.then(setStatus);
  }, []);

  if (!status) return null;
  if (!status.configured || !status.storage) {
    return (
      <p className="rounded-md bg-muted/60 p-2 text-xs text-muted-foreground">
        {!status.configured
          ? "Add HIGGSFIELD_API_KEY_ID and HIGGSFIELD_API_KEY_SECRET to generate images with AI."
          : "Set up Firebase Storage to generate images with AI (generated images are kept there)."}
      </p>
    );
  }
  return (
    <>
      <Button variant="outline" size="sm" className="w-full" onClick={() => setOpen(true)}>
        <Sparkles className="size-4" />
        Generate with AI
      </Button>
      {open && (
        <AiImageDialog
          campaignId={campaignId}
          products={products}
          background={status.background}
          onClose={() => setOpen(false)}
          onPick={onPick}
        />
      )}
    </>
  );
}

function AiImageDialog({
  campaignId,
  products,
  background,
  onClose,
  onPick,
}: {
  campaignId: string;
  products: { handle: string; title: string }[];
  background: boolean;
  onClose: () => void;
  onPick: (src: string) => void;
}) {
  const [presetId, setPresetId] = useState<AiPresetId>("product_scene");
  const [prompt, setPrompt] = useState("");
  const [productHandle, setProductHandle] = useState(products[0]?.handle ?? "");
  const [aspectRatio, setAspectRatio] = useState<string>("16:9");
  const [count, setCount] = useState(2);
  const [step, setStep] = useState<Step>({ kind: "form" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const closed = useRef(false);
  const preset = findPreset(presetId) ?? AI_PRESETS[0];
  const request = { preset: presetId, prompt, productHandle: preset.usesProduct ? productHandle : undefined, aspectRatio, count };

  useEffect(
    () => () => {
      closed.current = true;
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  async function estimate() {
    setError("");
    setBusy(true);
    const res = await estimateAiImageAction(request);
    setBusy(false);
    if (res.ok) setStep({ kind: "confirm", usd: res.usd, note: res.note });
    else setError(res.error);
  }

  async function generate() {
    setError("");
    setBusy(true);
    const res = await generateAiImageAction(request, campaignId);
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      setStep({ kind: "form" });
      return;
    }
    setStep({ kind: "working", jobId: res.jobId });
    const startedAt = Date.now();
    const poll = async () => {
      if (closed.current) return;
      const next = await pollAiImageAction(res.jobId);
      if (closed.current) return;
      if (next.ok && next.job.status === "completed") return setStep({ kind: "done", images: next.job.outputs.map((o) => o.src) });
      if (next.ok && (next.job.status === "failed" || next.job.status === "rejected")) {
        setError(next.job.error ?? "The generation failed.");
        return setStep({ kind: "form" });
      }
      if (Date.now() - startedAt > POLL_LIMIT_MS) {
        setError(background ? "This is taking a while. It will appear in Content → Files when it's ready." : "This is taking longer than usual. Try again later.");
        return setStep({ kind: "form" });
      }
      timer.current = setTimeout(poll, POLL_MS);
    };
    timer.current = setTimeout(poll, POLL_MS);
  }

  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Generate an image</DialogTitle>
          <DialogDescription>Made with Higgsfield on your own account. The image is saved to your Files.</DialogDescription>
        </DialogHeader>

        {step.kind === "form" && (
          <div className="space-y-3 text-sm">
            <div className="grid gap-2">
              {AI_PRESETS.map((p) => (
                <label key={p.id} className="flex cursor-pointer items-start gap-2 rounded-lg border p-2">
                  <input type="radio" name="ai-preset" checked={presetId === p.id} onChange={() => setPresetId(p.id)} className="mt-1" />
                  <span>
                    <span className="block font-medium">{p.name}</span>
                    <span className="block text-xs text-muted-foreground">{p.description}</span>
                  </span>
                </label>
              ))}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ai-prompt" className="text-[13px]">Describe the image</Label>
              <Textarea id="ai-prompt" rows={3} maxLength={4000} value={prompt} placeholder={preset.promptHint} onChange={(e) => setPrompt(e.target.value)} />
            </div>
            {preset.usesProduct && products.length > 0 && (
              <div className="space-y-1.5">
                <Label htmlFor="ai-product" className="text-[13px]">Product photo to use</Label>
                <select id="ai-product" value={productHandle} onChange={(e) => setProductHandle(e.target.value)} className={selectClass}>
                  <option value="">None</option>
                  {products.map((p) => (
                    <option key={p.handle} value={p.handle}>
                      {p.title}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1.5">
                <Label htmlFor="ai-aspect" className="text-[13px]">Shape</Label>
                <select id="ai-aspect" value={aspectRatio} onChange={(e) => setAspectRatio(e.target.value)} className={selectClass}>
                  {AI_ASPECT_RATIOS.map((a) => (
                    <option key={a.value} value={a.value}>
                      {a.label}
                    </option>
                  ))}
                </select>
              </div>
              {preset.maxImages > 1 && (
                <div className="space-y-1.5">
                  <Label htmlFor="ai-count" className="text-[13px]">Ideas</Label>
                  <select id="ai-count" value={count} onChange={(e) => setCount(Number(e.target.value))} className={selectClass}>
                    {Array.from({ length: preset.maxImages }, (_, i) => i + 1).map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          </div>
        )}

        {step.kind === "confirm" && (
          <div className="space-y-2 text-sm">
            <p>
              This costs about <span className="font-semibold">${step.usd.toFixed(2)}</span> on your Higgsfield account. You&apos;re only
              charged if it succeeds.
            </p>
            {step.note && <p className="text-muted-foreground">{step.note}</p>}
          </div>
        )}

        {step.kind === "working" && (
          <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" />
            {background
              ? "Generating… this usually takes under a minute. You can close this; the image will be saved to Content → Files."
              : "Generating… this usually takes under a minute. Keep this open until it's done."}
          </div>
        )}

        {step.kind === "done" && (
          <div className="grid grid-cols-2 gap-2">
            {step.images.map((src) => (
              <button
                key={src}
                type="button"
                onClick={() => {
                  onPick(src);
                  onClose();
                }}
                className="overflow-hidden rounded-lg border hover:ring-2 hover:ring-ring"
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- a plain preview of a fresh Storage upload */}
                <img src={src} alt="Generated option" className="aspect-video w-full bg-muted object-contain" />
              </button>
            ))}
          </div>
        )}

        {error && <p className="text-sm text-destructive">{error}</p>}

        <DialogFooter>
          {step.kind === "form" && (
            <Button onClick={estimate} disabled={busy || prompt.trim().length < 3}>
              {busy ? "Checking price…" : "Continue"}
            </Button>
          )}
          {step.kind === "confirm" && (
            <>
              <Button variant="outline" disabled={busy} onClick={() => setStep({ kind: "form" })}>
                Back
              </Button>
              <Button disabled={busy} onClick={generate}>
                {busy ? "Starting…" : "Generate"}
              </Button>
            </>
          )}
          {step.kind === "done" && <p className="text-xs text-muted-foreground">Pick one to use it in this block.</p>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
