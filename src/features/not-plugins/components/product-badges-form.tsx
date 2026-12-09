"use client";

import { Plus, Trash2 } from "lucide-react";
import { AdminCard } from "@/components/admin/admin-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Field,
  FormMessage,
  NativeSelect,
  RadioGroup,
  ToggleRow,
  useSettingsForm,
} from "@/features/settings/components/form-kit";
import {
  BESTSELLER_COUNTS,
  GUARANTEE_ICONS,
  MAX_GUARANTEES,
  PAYMENT_METHODS,
  type Guarantee,
  type GuaranteeIcon,
  type ProductBadgeSettings,
  type SaleBadgeStyle,
} from "@/features/not-plugins/product-badges";
import { saveProductBadgesAction } from "@/features/not-plugins/server/actions";

const SALE_OPTIONS: {
  value: SaleBadgeStyle;
  label: string;
  description: string;
}[] = [
  {
    value: "label",
    label: "“Sale”",
    description: "When the price is below the compare-at price.",
  },
  {
    value: "percent",
    label: "“Save 20%”",
    description: "The saving on the cheapest variant.",
  },
  { value: "off", label: "Don't show", description: "" },
];

export function ProductBadgesForm({
  initial,
}: {
  initial: ProductBadgeSettings;
}) {
  const form = useSettingsForm(initial, saveProductBadgesAction);
  const { value, update } = form;

  function setGuarantee(index: number, patch: Partial<Guarantee>) {
    update({
      guarantees: value.guarantees.map((g, i) =>
        i === index ? { ...g, ...patch } : g
      ),
    });
  }

  return (
    <div className="space-y-4">
      <FormMessage error={form.error} notice={form.notice} />
      <AdminCard
        title="Product card badges"
        description="Labels on product images in collections, search and product lists. A card shows at most two; “Sold out” replaces the rest."
      >
        <div className="space-y-5">
          <Field label="Sale badge">
            {() => (
              <RadioGroup
                name="sale-badge"
                value={value.sale}
                onChange={(sale) => update({ sale })}
                options={SALE_OPTIONS}
              />
            )}
          </Field>
          <ToggleRow
            label="“New” badge"
            description="On products added in the last 14 days (unless they're on sale)."
            checked={value.newBadge}
            onChange={(newBadge) => update({ newBadge })}
          />
          <ToggleRow
            label="Low stock badge"
            description="“Only 3 left” on cards, and “Only 3 left in stock” under the buy buttons on product pages. Only for products whose stock is tracked and can't be oversold."
            checked={value.lowStock}
            onChange={(lowStock) => update({ lowStock })}
          />
          {value.lowStock && (
            <Field label="Show at or below this many units">
              {(id) => (
                <Input
                  id={id}
                  type="number"
                  min={1}
                  max={50}
                  className="w-28"
                  value={value.lowStockThreshold}
                  onChange={(e) =>
                    update({ lowStockThreshold: Number(e.target.value) || 1 })
                  }
                />
              )}
            </Field>
          )}
          <ToggleRow
            label="Bestseller badge"
            description="On your top sellers by units sold in the last 90 days of paid orders. Refreshed every hour."
            checked={value.bestseller}
            onChange={(bestseller) => update({ bestseller })}
          />
          {value.bestseller && (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Products">
                {(id) => (
                  <NativeSelect
                    id={id}
                    value={String(value.bestsellerCount)}
                    options={BESTSELLER_COUNTS.map((n) => ({
                      value: String(n),
                      label: `Top ${n}`,
                    }))}
                    onChange={(e) =>
                      update({ bestsellerCount: Number(e.target.value) })
                    }
                  />
                )}
              </Field>
              <Field label="Badge text">
                {(id) => (
                  <Input
                    id={id}
                    value={value.bestsellerLabel}
                    maxLength={24}
                    onChange={(e) =>
                      update({ bestsellerLabel: e.target.value })
                    }
                  />
                )}
              </Field>
            </div>
          )}
        </div>
      </AdminCard>

      <AdminCard
        title="Trust badges"
        description="Guarantees and accepted payment methods under the buy buttons on product pages."
      >
        <div className="space-y-5">
          <ToggleRow
            label="Show trust badges on product pages"
            checked={value.trustEnabled}
            onChange={(trustEnabled) => update({ trustEnabled })}
          />
          <div className="space-y-2">
            <p className="text-[13px] font-medium">Guarantees</p>
            {value.guarantees.map((g, i) => (
              <div key={i} className="flex items-center gap-2">
                <NativeSelect
                  aria-label="Icon"
                  className="w-40"
                  value={g.icon}
                  options={GUARANTEE_ICONS.map((icon) => ({
                    value: icon.id,
                    label: icon.label,
                  }))}
                  onChange={(e) =>
                    setGuarantee(i, { icon: e.target.value as GuaranteeIcon })
                  }
                />
                <Input
                  aria-label="Text"
                  value={g.text}
                  maxLength={60}
                  placeholder="Free returns within 30 days"
                  onChange={(e) => setGuarantee(i, { text: e.target.value })}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Remove guarantee"
                  onClick={() =>
                    update({
                      guarantees: value.guarantees.filter((_, j) => j !== i),
                    })
                  }
                >
                  <Trash2 className="size-4" />
                </Button>
              </div>
            ))}
            {value.guarantees.length < MAX_GUARANTEES && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  update({
                    guarantees: [
                      ...value.guarantees,
                      { icon: "shield", text: "" },
                    ],
                  })
                }
              >
                <Plus className="size-4" /> Add guarantee
              </Button>
            )}
            <p className="text-muted-foreground text-xs">
              Only promise what your policies cover. Empty rows aren&apos;t
              saved.
            </p>
          </div>
          <div className="space-y-2">
            <p className="text-[13px] font-medium">Payment methods</p>
            <div className="grid gap-2 sm:grid-cols-3">
              {PAYMENT_METHODS.map((m) => (
                <label key={m.id} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    className="accent-neutral-900 dark:accent-white"
                    checked={value.paymentMethods.includes(m.id)}
                    onChange={(e) =>
                      update({
                        paymentMethods: e.target.checked
                          ? [...value.paymentMethods, m.id]
                          : value.paymentMethods.filter((id) => id !== m.id),
                      })
                    }
                  />
                  {m.label}
                </label>
              ))}
            </div>
            <p className="text-muted-foreground text-xs">
              Tick only the methods your Stripe Checkout offers (Stripe
              Dashboard → Settings → Payment methods).
            </p>
          </div>
        </div>
      </AdminCard>
      {form.saveBar}
    </div>
  );
}
