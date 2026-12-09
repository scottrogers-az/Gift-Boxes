"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { subscribeAction } from "@/features/marketing/server/subscribe-actions";
import { SUBSCRIBE_MESSAGES } from "@/components/storefront/newsletter-form";

export function ExitSignupForm({
  buttonLabel,
  discountCode,
  onDone,
}: {
  buttonLabel: string;
  discountCode: string;
  onDone: () => void;
}) {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<keyof typeof SUBSCRIBE_MESSAGES | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await subscribeAction(email, "exit_popup").catch(() => null);
    setBusy(false);
    if (res?.ok) setDone(res.outcome);
    else setError(res && !res.ok ? res.error : "Something went wrong. Please try again.");
  }

  if (done) {
    return (
      <div className="mt-4 space-y-3 text-sm">
        <p>{SUBSCRIBE_MESSAGES[done]}</p>
        {discountCode && done !== "pending" && (
          <p>
            Your code: <span className="font-mono font-semibold">{discountCode}</span>{" "}
            <Link href={`/discount/${encodeURIComponent(discountCode)}`} onClick={onDone} className="underline underline-offset-4">
              Apply it to your cart
            </Link>
          </p>
        )}
      </div>
    );
  }
  return (
    <form onSubmit={submit} className="mt-4 space-y-2">
      <div className="flex flex-col gap-2 sm:flex-row">
        <Input
          type="email"
          required
          autoComplete="email"
          placeholder="Email address"
          aria-label="Email address"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          disabled={busy}
          className="flex-1"
        />
        <Button type="submit" disabled={busy}>
          {busy ? "…" : buttonLabel || "Subscribe"}
        </Button>
      </div>
      {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
    </form>
  );
}
