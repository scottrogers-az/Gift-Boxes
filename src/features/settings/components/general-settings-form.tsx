"use client";

import { AdminCard } from "@/components/admin/admin-card";
import { Input } from "@/components/ui/input";
import { saveStoreSettings } from "@/features/settings/server/actions";
import { CURRENCY_OPTIONS } from "@/features/settings/options";
import { COUNTRIES } from "@/features/shipping/countries";
import type { MailingAddress } from "@/features/shared/types";
import type { StoreSettings } from "@/features/settings/types";
import { Field, FormMessage, NativeSelect, useSettingsForm } from "./form-kit";

export function GeneralSettingsForm({
  initial,
  timezones,
}: {
  initial: StoreSettings;
  timezones: { value: string; label: string }[];
}) {
  const form = useSettingsForm(initial, saveStoreSettings);
  const { value, update } = form;

  function updateAddress(patch: Partial<MailingAddress>) {
    update({ address: { ...value.address, ...patch } });
  }

  return (
    <>
      {form.saveBar}
      <FormMessage error={form.error} notice={form.notice} />

      <AdminCard title="Store details">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Store name" className="sm:col-span-2" hint="Shown in the storefront header, emails and browser tabs.">
            {(id) => <Input id={id} value={value.name} onChange={(e) => update({ name: e.target.value })} />}
          </Field>
          <Field label="Store email" hint="Customers see this in emails and policies.">
            {(id) => (
              <Input id={id} type="email" value={value.contactEmail} onChange={(e) => update({ contactEmail: e.target.value })} />
            )}
          </Field>
          <Field label="Store phone">
            {(id) => <Input id={id} type="tel" value={value.phone} onChange={(e) => update({ phone: e.target.value })} />}
          </Field>
        </div>
      </AdminCard>

      <AdminCard title="Business address" description="Used on invoices and as the address in your contact policy.">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Legal business name" className="sm:col-span-2">
            {(id) => (
              <Input id={id} value={value.address.company ?? ""} onChange={(e) => updateAddress({ company: e.target.value })} />
            )}
          </Field>
          <Field label="Country/region" className="sm:col-span-2">
            {(id) => (
              <NativeSelect
                id={id}
                value={value.address.countryCode ?? ""}
                onChange={(e) => {
                  const code = e.target.value;
                  updateAddress({ countryCode: code || null, country: COUNTRIES.find((c) => c.code === code)?.name ?? null });
                }}
                options={[{ value: "", label: "Select a country" }, ...COUNTRIES.map((c) => ({ value: c.code, label: c.name }))]}
              />
            )}
          </Field>
          <Field label="Address" className="sm:col-span-2">
            {(id) => (
              <Input id={id} value={value.address.address1 ?? ""} onChange={(e) => updateAddress({ address1: e.target.value })} />
            )}
          </Field>
          <Field label="Apartment, suite, etc." className="sm:col-span-2">
            {(id) => (
              <Input id={id} value={value.address.address2 ?? ""} onChange={(e) => updateAddress({ address2: e.target.value })} />
            )}
          </Field>
          <Field label="City">
            {(id) => <Input id={id} value={value.address.city ?? ""} onChange={(e) => updateAddress({ city: e.target.value })} />}
          </Field>
          <Field label="State/province">
            {(id) => (
              <Input id={id} value={value.address.province ?? ""} onChange={(e) => updateAddress({ province: e.target.value })} />
            )}
          </Field>
          <Field label="ZIP/postal code">
            {(id) => <Input id={id} value={value.address.zip ?? ""} onChange={(e) => updateAddress({ zip: e.target.value })} />}
          </Field>
        </div>
      </AdminCard>

      <AdminCard title="Store defaults">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Store currency" hint="The currency products are sold in. Changing it doesn't convert existing prices.">
            {(id) => (
              <NativeSelect id={id} value={value.currencyCode} onChange={(e) => update({ currencyCode: e.target.value })} options={CURRENCY_OPTIONS} />
            )}
          </Field>
          <Field label="Time zone" hint="Used for order timestamps and reports.">
            {(id) => (
              <NativeSelect id={id} value={value.timezone} onChange={(e) => update({ timezone: e.target.value })} options={timezones} />
            )}
          </Field>
          <Field label="Unit system">
            {(id) => (
              <NativeSelect
                id={id}
                value={value.unitSystem}
                onChange={(e) => {
                  const unitSystem = e.target.value as StoreSettings["unitSystem"];
                  update({ unitSystem, weightUnit: unitSystem === "metric" ? "kg" : "lb" });
                }}
                options={[
                  { value: "imperial", label: "Imperial system" },
                  { value: "metric", label: "Metric system" },
                ]}
              />
            )}
          </Field>
          <Field label="Default weight unit">
            {(id) => (
              <NativeSelect
                id={id}
                value={value.weightUnit}
                onChange={(e) => update({ weightUnit: e.target.value as StoreSettings["weightUnit"] })}
                options={
                  value.unitSystem === "metric"
                    ? [{ value: "kg", label: "Kilogram (kg)" }, { value: "g", label: "Gram (g)" }]
                    : [{ value: "lb", label: "Pound (lb)" }, { value: "oz", label: "Ounce (oz)" }]
                }
              />
            )}
          </Field>
        </div>
      </AdminCard>

      <AdminCard title="Order ID" description="Shown on the order page, customer pages and customer order notifications.">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Prefix">
            {(id) => <Input id={id} value={value.orderIdPrefix} onChange={(e) => update({ orderIdPrefix: e.target.value })} />}
          </Field>
          <Field label="Suffix">
            {(id) => <Input id={id} value={value.orderIdSuffix} onChange={(e) => update({ orderIdSuffix: e.target.value })} />}
          </Field>
        </div>
        <p className="mt-3 text-xs text-muted-foreground">
          Your order ID will appear as {value.orderIdPrefix}1001{value.orderIdSuffix}, {value.orderIdPrefix}1002
          {value.orderIdSuffix}, {value.orderIdPrefix}1003{value.orderIdSuffix} …
        </p>
      </AdminCard>
    </>
  );
}
