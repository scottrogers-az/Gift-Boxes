"use client";

import { AdminCard } from "@/components/admin/admin-card";
import {
  Field,
  FormMessage,
  NativeSelect,
  ToggleRow,
  useSettingsForm,
} from "@/features/settings/components/form-kit";
import type {
  StickyCartDevices,
  StickyCartSettings,
} from "@/features/not-plugins/sticky-cart";
import { saveStickyCartAction } from "@/features/not-plugins/server/actions";

const DEVICE_OPTIONS: { value: StickyCartDevices; label: string }[] = [
  { value: "all", label: "Mobile and desktop" },
  { value: "mobile", label: "Mobile only" },
  { value: "desktop", label: "Desktop only" },
];

export function StickyCartForm({ initial }: { initial: StickyCartSettings }) {
  const form = useSettingsForm(initial, saveStickyCartAction);
  const { value, update } = form;
  return (
    <div className="space-y-4">
      <FormMessage error={form.error} notice={form.notice} />
      <AdminCard
        title="Sticky add-to-cart bar"
        description="Keeps the price and an Add to cart button in view once shoppers scroll past the buy buttons on a product page."
      >
        <div className="space-y-5">
          <ToggleRow
            label="Show the sticky bar on product pages"
            description="It appears only after the main Add to cart button scrolls out of view, and uses the shopper's current variant and quantity."
            checked={value.enabled}
            onChange={(enabled) => update({ enabled })}
          />
          <Field label="Show on">
            {(id) => (
              <NativeSelect
                id={id}
                value={value.devices}
                options={DEVICE_OPTIONS}
                onChange={(e) =>
                  update({ devices: e.target.value as StickyCartDevices })
                }
              />
            )}
          </Field>
          <ToggleRow
            label="Show the selected variant"
            description="Adds the chosen options (for example “Sage / 1L”) under the product title."
            checked={value.showVariant}
            onChange={(showVariant) => update({ showVariant })}
          />
        </div>
      </AdminCard>
      {form.saveBar}
    </div>
  );
}
