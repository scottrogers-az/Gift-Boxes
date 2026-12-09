"use client";

import { Plus, Trash2, X } from "lucide-react";
import { AdminCard } from "@/components/admin/admin-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatMoney } from "@/lib/money";
import { saveShippingSettings } from "@/features/settings/server/actions";
import { COUNTRIES, REST_OF_WORLD, countryName } from "@/features/shipping/countries";
import type { ShippingRate, ShippingRateType, ShippingSettings, ShippingZone } from "@/features/shipping/types";
import { Field, FormMessage, NativeSelect, useSettingsForm } from "./form-kit";
import { MoneyInput } from "@/components/admin/money-input";

const RATE_TYPE_OPTIONS: { value: ShippingRateType; label: string }[] = [
  { value: "flat", label: "Flat rate" },
  { value: "price_based", label: "Based on order price" },
  { value: "free_over", label: "Free over a minimum" },
];

function newId(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 8)}`;
}

function describeRate(rate: ShippingRate, currency: string): string {
  const price = rate.type === "free_over" || rate.priceMinor === 0 ? "Free" : formatMoney(rate.priceMinor, currency);
  if (rate.type === "flat") return price;
  const min = rate.minSubtotalMinor !== null ? formatMoney(rate.minSubtotalMinor, currency) : null;
  const max = rate.maxSubtotalMinor !== null ? formatMoney(rate.maxSubtotalMinor, currency) : null;
  if (rate.type === "free_over") return min ? `Free on orders ${min}+` : "Free";
  if (min && max) return `${price} for orders ${min}–${max}`;
  if (min) return `${price} for orders ${min}+`;
  if (max) return `${price} for orders up to ${max}`;
  return price;
}

function RateEditor({
  rate,
  currency,
  onChange,
  onRemove,
}: {
  rate: ShippingRate;
  currency: string;
  onChange: (rate: ShippingRate) => void;
  onRemove: () => void;
}) {
  const set = (patch: Partial<ShippingRate>) => onChange({ ...rate, ...patch });
  return (
    <div className="space-y-3 rounded-lg border p-3">
      <div className="flex items-start gap-2">
        <div className="grid flex-1 gap-3 sm:grid-cols-2">
          <Field label="Rate name">
            {(id) => <Input id={id} value={rate.name} onChange={(e) => set({ name: e.target.value })} placeholder="Standard" />}
          </Field>
          <Field label="Condition">
            {(id) => (
              <NativeSelect
                id={id}
                value={rate.type}
                onChange={(e) => {
                  const type = e.target.value as ShippingRateType;
                  set({
                    type,
                    priceMinor: type === "free_over" ? 0 : rate.priceMinor,
                    minSubtotalMinor: type === "flat" ? null : rate.minSubtotalMinor,
                    maxSubtotalMinor: type === "price_based" ? rate.maxSubtotalMinor : null,
                  });
                }}
                options={RATE_TYPE_OPTIONS}
              />
            )}
          </Field>
          {rate.type !== "free_over" && (
            <Field label="Price">
              {(id) => <MoneyInput id={id} value={rate.priceMinor} currency={currency} onChange={(v) => set({ priceMinor: v ?? 0 })} />}
            </Field>
          )}
          {rate.type !== "flat" && (
            <Field label={rate.type === "free_over" ? "Free when order is at least" : "Minimum order price"}>
              {(id) => (
                <MoneyInput
                  id={id}
                  value={rate.minSubtotalMinor}
                  currency={currency}
                  placeholder="No minimum"
                  onChange={(v) => set({ minSubtotalMinor: v })}
                />
              )}
            </Field>
          )}
          {rate.type === "price_based" && (
            <Field label="Maximum order price">
              {(id) => (
                <MoneyInput
                  id={id}
                  value={rate.maxSubtotalMinor}
                  currency={currency}
                  placeholder="No limit"
                  onChange={(v) => set({ maxSubtotalMinor: v })}
                />
              )}
            </Field>
          )}
        </div>
        <Button type="button" variant="ghost" size="icon-sm" aria-label="Remove rate" onClick={onRemove}>
          <Trash2 />
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">{describeRate(rate, currency)}</p>
    </div>
  );
}

function ZoneEditor({
  zone,
  currency,
  takenCountries,
  onChange,
  onRemove,
}: {
  zone: ShippingZone;
  currency: string;
  takenCountries: Set<string>;
  onChange: (zone: ShippingZone) => void;
  onRemove: () => void;
}) {
  const set = (patch: Partial<ShippingZone>) => onChange({ ...zone, ...patch });
  const available = [
    ...(takenCountries.has(REST_OF_WORLD) || zone.countries.includes(REST_OF_WORLD)
      ? []
      : [{ value: REST_OF_WORLD, label: "Rest of world" }]),
    ...COUNTRIES.filter((c) => !takenCountries.has(c.code) && !zone.countries.includes(c.code)).map((c) => ({
      value: c.code,
      label: c.name,
    })),
  ];

  return (
    <AdminCard
      title={zone.name || "New shipping zone"}
      actions={
        <Button type="button" variant="ghost" size="sm" onClick={onRemove}>
          <Trash2 /> Delete zone
        </Button>
      }
    >
      <div className="space-y-4">
        <Field label="Zone name" hint="Customers won't see this.">
          {(id) => <Input id={id} value={zone.name} onChange={(e) => set({ name: e.target.value })} />}
        </Field>

        <div className="space-y-2">
          <p className="text-[13px] font-medium">Countries and regions</p>
          <div className="flex flex-wrap gap-1.5">
            {zone.countries.length === 0 && <span className="text-xs text-muted-foreground">No countries yet.</span>}
            {zone.countries.map((code) => (
              <span key={code} className="inline-flex items-center gap-1 rounded-md bg-neutral-100 px-2 py-0.5 text-xs dark:bg-neutral-800">
                {countryName(code)}
                <button
                  type="button"
                  aria-label={`Remove ${countryName(code)}`}
                  onClick={() => set({ countries: zone.countries.filter((c) => c !== code) })}
                >
                  <X className="size-3" />
                </button>
              </span>
            ))}
          </div>
          <NativeSelect
            aria-label="Add country"
            value=""
            onChange={(e) => e.target.value && set({ countries: [...zone.countries, e.target.value] })}
            options={[{ value: "", label: "Add a country or region…" }, ...available]}
            className="sm:w-72"
          />
        </div>

        <div className="space-y-2">
          <p className="text-[13px] font-medium">Rates</p>
          {zone.rates.map((rate, i) => (
            <RateEditor
              key={rate.id}
              rate={rate}
              currency={currency}
              onChange={(next) => set({ rates: zone.rates.map((r, j) => (j === i ? next : r)) })}
              onRemove={() => set({ rates: zone.rates.filter((_, j) => j !== i) })}
            />
          ))}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() =>
              set({
                rates: [
                  ...zone.rates,
                  { id: newId("rate"), name: "", type: "flat", priceMinor: 0, minSubtotalMinor: null, maxSubtotalMinor: null },
                ],
              })
            }
          >
            <Plus /> Add rate
          </Button>
        </div>
      </div>
    </AdminCard>
  );
}

export function ShippingSettingsForm({ initial, currency }: { initial: ShippingSettings; currency: string }) {
  const form = useSettingsForm(initial, saveShippingSettings);
  const { zones } = form.value;

  function setZones(next: ShippingZone[]) {
    form.update({ zones: next });
  }

  return (
    <>
      {form.saveBar}
      <FormMessage error={form.error} notice={form.notice} />
      <p className="text-[13px] text-muted-foreground">
        Customers in a zone see that zone&apos;s rates at checkout. Countries not in any zone can&apos;t be shipped to unless
        a zone includes &ldquo;Rest of world&rdquo;. Zones and rates without a name are dropped when you save.
      </p>
      {zones.map((zone, i) => (
        <ZoneEditor
          key={zone.id}
          zone={zone}
          currency={currency}
          takenCountries={new Set(zones.filter((_, j) => j !== i).flatMap((z) => z.countries))}
          onChange={(next) => setZones(zones.map((z, j) => (j === i ? next : z)))}
          onRemove={() => setZones(zones.filter((_, j) => j !== i))}
        />
      ))}
      <Button
        type="button"
        variant="outline"
        onClick={() => setZones([...zones, { id: newId("zone"), name: "", countries: [], rates: [] }])}
      >
        <Plus /> Create shipping zone
      </Button>
    </>
  );
}
