"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { unsubscribeAction } from "@/features/marketing/server/subscribe-actions";

export function UnsubscribeForm({ email, signature, campaignId }: { email: string; signature: string; campaignId: string | null }) {
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  if (done) {
    return <p className="text-muted-foreground">You&apos;ve been unsubscribed. {email} won&apos;t get marketing emails from us anymore.</p>;
  }
  return (
    <div className="space-y-4">
      <p className="text-muted-foreground">
        Stop marketing emails to <span className="font-medium text-foreground">{email}</span>? You&apos;ll still get emails
        about your orders.
      </p>
      <Button
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            const res = await unsubscribeAction(email, signature, campaignId);
            if (res.ok) setDone(true);
            else setError(res.error);
          })
        }
      >
        {pending ? "Unsubscribing…" : "Unsubscribe"}
      </Button>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </div>
  );
}
