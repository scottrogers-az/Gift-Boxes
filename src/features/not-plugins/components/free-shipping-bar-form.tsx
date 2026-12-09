"use client";

import Link from "next/link";
import { AdminCard } from "@/components/admin/admin-card";
import { Input } from "@/components/ui/input";
import {
  Field,
  FormMessage,
  ToggleRow,
  useSettingsForm,
} from "@/features/settings/components/form-kit";
import {
  AMOUNT_PLACEHOLDER,
  type FreeShippingBarSettings,
} from "@/features/not-plugins/free-shipping-bar";
import { saveFreeShippingBarAction } from "@/features/not-plugins/server/actions";

export interface ZoneThreshold {
  name: string;
  /** Formatted minimum, "Always free", or null when the zone has no free rate. */
  label: string | null;
}

export function FreeShippingBarForm({
  initial,
  zones,
}: {
  initial: FreeShippingBarSettings;
  zones: ZoneThreshold[];
}) {
  const form = useSettingsForm(initial, saveFreeShippingBarAction);
  const { value, update } = form;
  const anyFree = zones.some((z) => z.label !== null);
  return (
    <div className="space-y-4">
      <FormMessage error={form.error} notice={form.notice} />
      <AdminCard
        title="Free shipping bar"
        description="Shows shoppers how much more to add for free shipping, in the cart drawer and on the cart page."
      >
        <div className="space-y-5">
          <ToggleRow
            label="Show the free shipping bar"
            description="Hidden when the shopper's shipping zone has no free rate."
            checked={value.enabled}
            onChange={(enabled) => update({ enabled })}
          />
          <Field
            label="Progress message"
            hint={`${AMOUNT_PLACEHOLDER} is replaced by the amount left to spend.`}
          >
            {(id) => (
              <Input
                id={id}
                value={value.progressMessage}
                maxLength={120}
                onChange={(e) => update({ progressMessage: e.target.value })}
              />
            )}
          </Field>
          <Field label="Message once free shipping is unlocked">
            {(id) => (
              <Input
                id={id}
                value={value.successMessage}
                maxLength={120}
                onChange={(e) => update({ successMessage: e.target.value })}
              />
            )}
          </Field>
        </div>
      </AdminCard>

      <AdminCard
        title="Free shipping minimums"
        description="Taken from your shipping rates: the shopper's zone is matched by their location, falling back to your store's country."
      >
        <div className="space-y-3 text-sm">
          {zones.length === 0 ? (
            <p className="text-muted-foreground">No shipping zones yet.</p>
          ) : (
            <ul className="divide-y">
              {zones.map((z) => (
                <li key={z.name} className="flex justify-between py-2">
                  <span>{z.name}</span>
                  <span
                    className={
                      z.label ? "tabular-nums" : "text-muted-foreground"
                    }
                  >
                    {z.label ?? "No free rate"}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {!anyFree && (
            <p className="text-muted-foreground">
              Add a &quot;Free over a minimum&quot; rate to a zone for the bar
              to show.
            </p>
          )}
          <p className="text-muted-foreground text-xs">
            The bar counts the cart subtotal before discount codes. Change the
            minimums in{" "}
            <Link
              href="/admin/settings/shipping"
              className="underline underline-offset-2"
            >
              Settings → Shipping
            </Link>
            .
          </p>
        </div>
      </AdminCard>
      {form.saveBar}
    </div>
  );
}
