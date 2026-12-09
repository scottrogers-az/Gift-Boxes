"use client";

import { useState, useTransition } from "react";
import { BellRing, Check } from "lucide-react";
import { requestBackInStockAction } from "@/features/not-plugins/server/storefront-actions";
import type { BackInStockSettings } from "@/features/not-plugins/back-in-stock";

/** Not Plugins → Back in stock: shown when the selected variant is sold out (keyed by variant, so it resets on a change). */
export function BackInStockForm({
  settings,
  productId,
  variantId,
}: {
  settings: BackInStockSettings;
  productId: string;
  variantId: string;
}) {
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [marketing, setMarketing] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [pending, startTransition] = useTransition();

  if (done) {
    return (
      <p className="flex items-center gap-2 text-sm" role="status">
        <Check className="size-4 shrink-0" aria-hidden />
        We&apos;ll email you as soon as it&apos;s back.
      </p>
    );
  }

  if (!open) {
    return (
      <button
        type="button"
        className="btn btn-outline h-12 w-full gap-2"
        onClick={() => setOpen(true)}
      >
        <BellRing className="size-4" strokeWidth={1.6} aria-hidden />
        {settings.buttonLabel}
      </button>
    );
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    startTransition(async () => {
      const res = await requestBackInStockAction({
        email,
        productId,
        variantId,
        marketing,
      });
      if (res.ok) setDone(true);
      else setError(res.error);
    });
  }

  return (
    <form onSubmit={submit} className="space-y-2.5">
      <p className="text-sm">
        Enter your email and we&apos;ll let you know when this is available
        again.
      </p>
      <div className="flex gap-2">
        <input
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Email address"
          aria-label="Email address"
          className="border-input bg-background focus:border-foreground h-12 min-w-0 flex-1 rounded-[var(--button-radius)] border px-4 text-sm outline-none"
        />
        <button
          type="submit"
          className="btn btn-primary h-12 px-5"
          disabled={pending}
        >
          {pending ? "Saving…" : "Notify me"}
        </button>
      </div>
      {settings.offerMarketing && (
        <label className="text-muted-foreground flex items-center gap-2 text-xs">
          <input
            type="checkbox"
            checked={marketing}
            onChange={(e) => setMarketing(e.target.checked)}
          />
          Also email me news and offers
        </label>
      )}
      {error && (
        <p className="text-destructive text-sm" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}
