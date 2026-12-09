"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { confirmSubscriptionAction } from "@/features/marketing/server/subscribe-actions";

export function ConfirmSubscriptionForm({ email, requestedAt, signature }: { email: string; requestedAt: number; signature: string }) {
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  if (done) return <p className="text-muted-foreground">You&apos;re subscribed. Look out for our next email.</p>;
  return (
    <div className="space-y-4">
      <p className="text-muted-foreground">
        Confirm you&apos;d like emails about new products and offers at{" "}
        <span className="font-medium text-foreground">{email}</span>.
      </p>
      <Button
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            const res = await confirmSubscriptionAction(email, requestedAt, signature);
            if (res.ok) setDone(true);
            else setError(res.error);
          })
        }
      >
        {pending ? "Confirming…" : "Confirm subscription"}
      </Button>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </div>
  );
}
