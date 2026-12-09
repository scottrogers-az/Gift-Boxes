"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AdminCard } from "@/components/admin/admin-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  deleteCampaignAction,
  duplicateCampaignAction,
  saveAsTemplateAction,
  sendTestEmailAction,
} from "@/features/email/server/actions";

export function CampaignTestSend({ campaignId, defaultEmail }: { campaignId: string; defaultEmail: string }) {
  const [emails, setEmails] = useState(defaultEmail);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <AdminCard title="Send a test" description="Up to 5 addresses, separated by commas. Personalisation uses sample values.">
      <div className="flex flex-col gap-2 sm:flex-row">
        <Input value={emails} onChange={(e) => setEmails(e.target.value)} aria-label="Test email addresses" placeholder="you@example.com" />
        <Button
          variant="outline"
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              const res = await sendTestEmailAction(campaignId, emails.split(/[,\s]+/).filter(Boolean));
              setMessage(
                res.ok
                  ? {
                      ok: true,
                      text: `Test sent to ${res.sent} address${res.sent === 1 ? "" : "es"}.${res.dropped > 0 ? ` ${res.dropped} more skipped (5 at most).` : ""}`,
                    }
                  : { ok: false, text: res.error },
              );
            })
          }
        >
          {pending ? "Sending…" : "Send test"}
        </Button>
      </div>
      {message && <p className={`mt-2 text-sm ${message.ok ? "text-muted-foreground" : "text-destructive"}`}>{message.text}</p>}
    </AdminCard>
  );
}

export function CampaignMenu({ campaignId, name, isDraft }: { campaignId: string; name: string; isDraft: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");

  const run = (fn: () => Promise<void>) =>
    startTransition(async () => {
      setError("");
      await fn();
    });

  return (
    <div className="flex flex-wrap items-center gap-2">
      {isDraft && (
        <Button render={<Link href={`/admin/marketing/campaigns/${campaignId}/edit`} />} nativeButton={false}>
          Edit email
        </Button>
      )}
      <Button
        variant="outline"
        disabled={pending}
        onClick={() =>
          run(async () => {
            const res = await duplicateCampaignAction(campaignId);
            if (res.ok) router.push(`/admin/marketing/campaigns/${res.id}/edit`);
            else setError(res.error);
          })
        }
      >
        Duplicate
      </Button>
      <Button
        variant="outline"
        disabled={pending}
        onClick={() =>
          run(async () => {
            const res = await saveAsTemplateAction(campaignId, name);
            setError(res.ok ? "" : res.error);
            if (res.ok) router.refresh();
          })
        }
      >
        Save as template
      </Button>
      {isDraft && (
        <Button
          variant="ghost"
          className="text-destructive"
          disabled={pending}
          onClick={() =>
            run(async () => {
              const res = await deleteCampaignAction(campaignId);
              if (res.ok) router.push("/admin/marketing/campaigns");
              else setError(res.error);
            })
          }
        >
          Delete
        </Button>
      )}
      {error && <p className="w-full text-sm text-destructive">{error}</p>}
    </div>
  );
}
