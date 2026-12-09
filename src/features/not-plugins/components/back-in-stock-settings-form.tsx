"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AdminCard } from "@/components/admin/admin-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Field,
  FormMessage,
  ToggleRow,
  useSettingsForm,
} from "@/features/settings/components/form-kit";
import type { BackInStockSettings } from "@/features/not-plugins/back-in-stock";
import type { BackInStockOverview } from "@/features/not-plugins/server/back-in-stock";
import {
  saveBackInStockAction,
  sendBackInStockAlertsAction,
} from "@/features/not-plugins/server/actions";

export function BackInStockSettingsForm({
  initial,
  overview,
  qstashVerified,
  emailConfigured,
}: {
  initial: BackInStockSettings;
  overview: BackInStockOverview;
  qstashVerified: boolean;
  emailConfigured: boolean;
}) {
  const router = useRouter();
  const form = useSettingsForm(initial, saveBackInStockAction);
  const { value, update } = form;
  const [sending, startSending] = useTransition();
  const [runMessage, setRunMessage] = useState<string | null>(null);

  function sendNow() {
    setRunMessage(null);
    startSending(async () => {
      const res = await sendBackInStockAlertsAction();
      if (!res.ok) {
        setRunMessage(res.error);
        return;
      }
      const { sent, skipped, failed, more } = res.run;
      setRunMessage(
        `Sent ${sent}, skipped ${skipped}${failed ? `, ${failed} failed (retried next time)` : ""}.${more ? " More to send: press again." : ""}`
      );
      router.refresh();
    });
  }

  return (
    <div className="space-y-4">
      <FormMessage error={form.error} notice={form.notice} />
      {!emailConfigured && (
        <FormMessage error="Email isn't set up. Add RESEND_API_KEY and RESEND_FROM_EMAIL to send back-in-stock alerts." />
      )}
      <AdminCard
        title="Back-in-stock alerts"
        description="Adds a “Notify me” button to sold-out variants on product pages and emails shoppers once the variant is available again."
      >
        <div className="space-y-5">
          <ToggleRow
            label="Offer back-in-stock alerts"
            description="Shown for variants that are out of stock and can't be oversold."
            checked={value.enabled}
            onChange={(enabled) => update({ enabled })}
          />
          <Field label="Button text">
            {(id) => (
              <Input
                id={id}
                value={value.buttonLabel}
                maxLength={40}
                onChange={(e) => update({ buttonLabel: e.target.value })}
              />
            )}
          </Field>
          <ToggleRow
            label="Offer to subscribe to marketing emails"
            description="Adds an unticked “Also email me news and offers” box. Ticking it is a normal sign-up, so double opt-in applies."
            checked={value.offerMarketing}
            onChange={(offerMarketing) => update({ offerMarketing })}
          />
          <p className="text-muted-foreground text-xs">
            Edit the email in{" "}
            <Link
              href="/admin/settings/notifications/back_in_stock"
              className="underline underline-offset-2"
            >
              Settings → Notifications → Back in stock
            </Link>
            .
          </p>
        </div>
      </AdminCard>

      <AdminCard title="Waiting shoppers">
        <div className="space-y-3 text-sm">
          <p>
            {overview.waiting} waiting · {overview.sent} alerts sent
          </p>
          {overview.top.length > 0 && (
            <ul className="divide-y">
              {overview.top.map((p) => (
                <li key={p.productId} className="flex justify-between py-2">
                  <Link
                    href={`/admin/products/${p.productId}`}
                    className="underline-offset-2 hover:underline"
                  >
                    {p.title}
                  </Link>
                  <span className="text-muted-foreground tabular-nums">
                    {p.waiting} waiting
                  </span>
                </li>
              ))}
            </ul>
          )}
          {qstashVerified ? (
            <p className="text-muted-foreground">
              Alerts go out when stock is added, with an hourly check for
              anything missed.
            </p>
          ) : (
            <p className="text-muted-foreground">
              Alerts go out when stock is added. Background jobs aren&apos;t set
              up, so anything missed (for example a variant switched to
              “continue selling”) only goes out when you press the button below.{" "}
              <Link
                href="/admin/settings/background-jobs"
                className="underline underline-offset-2"
              >
                Set up QStash
              </Link>{" "}
              for an hourly check.
            </p>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={sendNow}
            disabled={sending || overview.waiting === 0 || !initial.enabled}
          >
            {sending ? "Sending…" : "Send alerts now"}
          </Button>
          {runMessage && <p className="text-muted-foreground">{runMessage}</p>}
        </div>
      </AdminCard>
      {form.saveBar}
    </div>
  );
}
