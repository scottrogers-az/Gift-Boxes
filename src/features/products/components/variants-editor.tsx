"use client";

import { useState } from "react";
import Image from "next/image";
import { imageProps } from "@/lib/images";
import { Plus, Trash2, X } from "lucide-react";
import { generateVariants } from "@/features/products/variants";
import {
  MAX_PRODUCT_OPTIONS,
  type ProductMedia,
  type ProductOption,
  type ProductVariant,
} from "@/features/products/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AdminCard } from "@/components/admin/admin-card";
import { MoneyInput } from "@/components/admin/money-input";
import { selectClass } from "./form-fields";

interface VariantsEditorProps {
  options: ProductOption[];
  variants: ProductVariant[];
  media: ProductMedia[];
  onChange: (options: ProductOption[], variants: ProductVariant[]) => void;
  /** Supplier name when options, variants, SKUs and stock mirror a supplier and can't be edited. */
  lockedBy?: string | null;
}

const SUGGESTED_NAMES = ["Size", "Color", "Material", "Style"];

export function VariantsEditor({ options, variants, media, onChange, lockedBy }: VariantsEditorProps) {
  function setOptions(next: ProductOption[]) {
    onChange(next, generateVariants(next, variants));
  }

  function updateOption(index: number, patch: Partial<ProductOption>) {
    setOptions(options.map((o, i) => (i === index ? { ...o, ...patch } : o)));
  }

  function updateVariant(id: string, patch: Partial<ProductVariant>) {
    onChange(options, variants.map((v) => (v.id === id ? { ...v, ...patch } : v)));
  }

  const hasOptions = options.length > 0;

  return (
    <AdminCard title="Variants" padded={false}>
      {lockedBy ? (
        <p className="px-4 pb-4 text-xs text-muted-foreground">
          Options, variants, SKUs and stock come from {lockedBy} and can&apos;t be changed here. Prices are yours to set.
        </p>
      ) : (
      <div className="space-y-3 px-4 pb-4">
        {options.map((option, index) => (
          <OptionRow
            key={index}
            option={option}
            index={index}
            usedNames={options.filter((_, i) => i !== index).map((o) => o.name.toLowerCase())}
            onChange={(patch) => updateOption(index, patch)}
            onRemove={() => setOptions(options.filter((_, i) => i !== index))}
          />
        ))}
        {options.length < MAX_PRODUCT_OPTIONS && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              const used = new Set(options.map((o) => o.name.toLowerCase()));
              const name = SUGGESTED_NAMES.find((n) => !used.has(n.toLowerCase())) ?? "";
              onChange([...options, { name, values: [] }], variants);
            }}
          >
            <Plus />
            {hasOptions ? "Add another option" : "Add options like size or color"}
          </Button>
        )}
      </div>
      )}

      {hasOptions && variants.some((v) => v.optionValues.length > 0) && (
        <div className="overflow-x-auto border-t">
          <table className="w-full min-w-[760px] text-[13px]">
            <thead className="bg-neutral-50 text-left text-xs text-muted-foreground dark:bg-neutral-900">
              <tr>
                <th className="px-3 py-2 font-medium">Variant</th>
                <th className="w-28 px-2 py-2 font-medium">Price</th>
                <th className="w-28 px-2 py-2 font-medium">Compare-at</th>
                <th className="w-24 px-2 py-2 font-medium">Available</th>
                <th className="w-32 px-2 py-2 font-medium">SKU</th>
                <th className="w-32 px-2 py-2 font-medium">Barcode</th>
                <th className="w-36 px-2 py-2 font-medium">Image</th>
              </tr>
            </thead>
            <tbody>
              {variants.map((variant) => {
                const image = media.find((m) => m.id === variant.imageId);
                return (
                  <tr key={variant.id} className="border-t">
                    <td className="px-3 py-2">
                      <div className="flex items-center gap-2">
                        <span className="relative size-8 shrink-0 overflow-hidden rounded border bg-neutral-50 dark:bg-neutral-900">
                          {image && <Image {...imageProps(image.src)} alt="" fill className="object-cover" sizes="32px" />}
                        </span>
                        <span className="font-medium">{variant.title}</span>
                      </div>
                    </td>
                    <td className="px-2 py-2">
                      <MoneyInput
                        aria-label={`${variant.title} price`}
                        value={variant.price}
                        onChange={(price) => updateVariant(variant.id, { price: price ?? 0 })}
                      />
                    </td>
                    <td className="px-2 py-2">
                      <MoneyInput
                        aria-label={`${variant.title} compare-at price`}
                        value={variant.compareAtPrice}
                        placeholder=""
                        onChange={(compareAtPrice) => updateVariant(variant.id, { compareAtPrice })}
                      />
                    </td>
                    <td className="px-2 py-2">
                      <Input
                        type="number"
                        aria-label={`${variant.title} available`}
                        value={variant.inventoryQuantity}
                        disabled={!variant.tracked || !!lockedBy}
                        onChange={(e) =>
                          updateVariant(variant.id, { inventoryQuantity: Math.round(Number(e.target.value) || 0) })
                        }
                      />
                    </td>
                    <td className="px-2 py-2">
                      <Input
                        aria-label={`${variant.title} SKU`}
                        value={variant.sku ?? ""}
                        disabled={!!lockedBy}
                        onChange={(e) => updateVariant(variant.id, { sku: e.target.value || null })}
                      />
                    </td>
                    <td className="px-2 py-2">
                      <Input
                        aria-label={`${variant.title} barcode`}
                        value={variant.barcode ?? ""}
                        onChange={(e) => updateVariant(variant.id, { barcode: e.target.value || null })}
                      />
                    </td>
                    <td className="px-2 py-2">
                      <select
                        aria-label={`${variant.title} image`}
                        className={selectClass}
                        value={variant.imageId ?? ""}
                        onChange={(e) => updateVariant(variant.id, { imageId: e.target.value || null })}
                      >
                        <option value="">None</option>
                        {media.map((m, i) => (
                          <option key={m.id} value={m.id}>
                            {m.alt ? m.alt.slice(0, 30) : `Image ${i + 1}`}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </AdminCard>
  );
}

function OptionRow({
  option,
  index,
  usedNames,
  onChange,
  onRemove,
}: {
  option: ProductOption;
  index: number;
  usedNames: string[];
  onChange: (patch: Partial<ProductOption>) => void;
  onRemove: () => void;
}) {
  const [value, setValue] = useState("");
  const duplicateName = option.name.trim() !== "" && usedNames.includes(option.name.trim().toLowerCase());

  function addValue() {
    const next = value.trim();
    if (next && !option.values.includes(next)) onChange({ values: [...option.values, next] });
    setValue("");
  }

  return (
    <div className="space-y-2 rounded-lg border p-3">
      <div className="flex items-start gap-2">
        <div className="flex-1 space-y-1">
          <Input
            aria-label={`Option ${index + 1} name`}
            placeholder="Option name"
            value={option.name}
            onChange={(e) => onChange({ name: e.target.value })}
          />
          {duplicateName && <p className="text-xs text-destructive">You&apos;ve already used this option name.</p>}
        </div>
        <Button type="button" variant="ghost" size="icon" aria-label="Remove option" onClick={onRemove}>
          <Trash2 />
        </Button>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {option.values.map((v) => (
          <span
            key={v}
            className="inline-flex items-center gap-1 rounded-md bg-neutral-200/70 py-0.5 pr-1 pl-2 text-xs dark:bg-neutral-800"
          >
            {v}
            <button
              type="button"
              aria-label={`Remove ${v}`}
              onClick={() => onChange({ values: option.values.filter((x) => x !== v) })}
              className="rounded p-0.5 hover:bg-black/10 dark:hover:bg-white/10"
            >
              <X className="size-3" />
            </button>
          </span>
        ))}
      </div>
      <Input
        aria-label={`Add value to ${option.name || `option ${index + 1}`}`}
        placeholder={option.values.length ? "Add another value" : "Add value, then press Enter"}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === ",") {
            e.preventDefault();
            addValue();
          }
        }}
        onBlur={addValue}
      />
    </div>
  );
}
