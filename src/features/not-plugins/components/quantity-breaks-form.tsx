"use client";

import { Plus, Trash2 } from "lucide-react";
import { AdminCard } from "@/components/admin/admin-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  FormMessage,
  RadioGroup,
  ToggleRow,
  useSettingsForm,
} from "@/features/settings/components/form-kit";
import { ResourcePicker } from "@/features/discounts/components/resource-picker";
import type { PickerItem } from "@/features/discounts/server/editor-data";
import {
  MAX_TIERS,
  type QuantityBreakScope,
  type QuantityBreakSettings,
  type QuantityBreakTier,
} from "@/features/not-plugins/quantity-breaks";
import { saveQuantityBreaksAction } from "@/features/not-plugins/server/actions";

export function QuantityBreaksForm({
  initial,
  products,
  collections,
}: {
  initial: QuantityBreakSettings;
  products: PickerItem[];
  collections: PickerItem[];
}) {
  const form = useSettingsForm(initial, saveQuantityBreaksAction);
  const { value, update } = form;

  function setTier(i: number, patch: Partial<QuantityBreakTier>) {
    update({
      tiers: value.tiers.map((t, j) => (j === i ? { ...t, ...patch } : t)),
    });
  }

  function addTier() {
    const last = value.tiers[value.tiers.length - 1];
    update({
      tiers: [
        ...value.tiers,
        {
          minQuantity: (last?.minQuantity ?? 1) + 1,
          percentOff: Math.min(90, (last?.percentOff ?? 5) + 5),
          label: "",
        },
      ],
    });
  }

  return (
    <div className="space-y-4">
      <FormMessage error={form.error} notice={form.notice} />
      <AdminCard
        title="Quantity breaks"
        description="Buy more, save more. Shoppers see the tiers above the Add to cart button; the saving is applied in the cart and at checkout."
      >
        <ToggleRow
          label="Offer quantity breaks"
          description="Units of the same product count together, across colours and sizes."
          checked={value.enabled}
          onChange={(enabled) => update({ enabled })}
        />
      </AdminCard>

      <AdminCard
        title="Tiers"
        description="Each tier is a percentage off every unit once the shopper buys that many."
      >
        <div className="space-y-3">
          {value.tiers.map((tier, i) => (
            <div
              key={i}
              className="grid grid-cols-[1fr_1fr_1.4fr_auto] items-end gap-2"
            >
              <label className="space-y-1 text-[13px]">
                <span>Buy at least</span>
                <Input
                  type="number"
                  min={2}
                  max={999}
                  value={tier.minQuantity}
                  onChange={(e) =>
                    setTier(i, { minQuantity: Number(e.target.value) })
                  }
                />
              </label>
              <label className="space-y-1 text-[13px]">
                <span>% off</span>
                <Input
                  type="number"
                  min={1}
                  max={90}
                  step={0.5}
                  value={tier.percentOff}
                  onChange={(e) =>
                    setTier(i, { percentOff: Number(e.target.value) })
                  }
                />
              </label>
              <label className="space-y-1 text-[13px]">
                <span>Badge (optional)</span>
                <Input
                  value={tier.label}
                  maxLength={30}
                  placeholder="Most popular"
                  onChange={(e) => setTier(i, { label: e.target.value })}
                />
              </label>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Remove tier"
                onClick={() =>
                  update({ tiers: value.tiers.filter((_, j) => j !== i) })
                }
              >
                <Trash2 className="size-4" />
              </Button>
            </div>
          ))}
          {value.tiers.length < MAX_TIERS && (
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5"
              onClick={addTier}
            >
              <Plus className="size-4" />
              Add tier
            </Button>
          )}
        </div>
      </AdminCard>

      <AdminCard title="Applies to">
        <div className="space-y-4">
          <RadioGroup<QuantityBreakScope>
            name="scope"
            value={value.scope}
            onChange={(scope) => update({ scope })}
            options={[
              { value: "all", label: "All products" },
              { value: "collections", label: "Specific collections" },
              { value: "products", label: "Specific products" },
            ]}
          />
          {value.scope === "collections" && (
            <ResourcePicker
              noun="collections"
              items={collections}
              selected={value.collectionIds}
              onChange={(collectionIds) => update({ collectionIds })}
            />
          )}
          {value.scope === "products" && (
            <ResourcePicker
              noun="products"
              items={products}
              selected={value.productIds}
              onChange={(productIds) => update({ productIds })}
            />
          )}
        </div>
      </AdminCard>

      <AdminCard title="Combinations">
        <ToggleRow
          label="Let discount codes combine with quantity breaks"
          description="Off: a cart with quantity break savings can't also use a discount code."
          checked={value.combinesWithDiscountCodes}
          onChange={(combinesWithDiscountCodes) =>
            update({ combinesWithDiscountCodes })
          }
        />
      </AdminCard>
      {form.saveBar}
    </div>
  );
}
