"use client";

import { AdminCard } from "@/components/admin/admin-card";
import { saveTaxSettings } from "@/features/settings/server/actions";
import type { TaxSettings } from "@/features/taxes/types";
import { FormMessage, RadioGroup, ToggleRow, useSettingsForm } from "./form-kit";

export function TaxSettingsForm({ initial }: { initial: TaxSettings }) {
  const form = useSettingsForm(initial, saveTaxSettings);
  const { value, update } = form;

  return (
    <>
      {form.saveBar}
      <FormMessage error={form.error} notice={form.notice} />

      <AdminCard title="Tax collection" description="How taxes are calculated at checkout.">
        <RadioGroup
          name="taxMode"
          value={value.mode}
          onChange={(mode) => update({ mode })}
          options={[
            { value: "none", label: "Don't collect tax", description: "Prices are charged exactly as listed." },
            {
              value: "stripe_automatic",
              label: "Stripe automatic tax",
              description:
                "Stripe Tax calculates and adds tax at checkout from the customer's address. Turn on Stripe Tax and add your registrations in your Stripe Dashboard first.",
            },
          ]}
        />
      </AdminCard>

      <AdminCard title="Tax calculations">
        <div className="space-y-4">
          <ToggleRow
            label="Include sales tax in product price and shipping rate"
            description="Common in the EU, UK and Australia. Leave off for US-style pricing where tax is added at checkout."
            checked={value.pricesIncludeTax}
            onChange={(pricesIncludeTax) => update({ pricesIncludeTax })}
            disabled={value.mode === "none"}
          />
          <ToggleRow
            label="Charge tax on shipping rates"
            checked={value.chargeTaxOnShipping}
            onChange={(chargeTaxOnShipping) => update({ chargeTaxOnShipping })}
            disabled={value.mode === "none"}
          />
        </div>
      </AdminCard>
    </>
  );
}
