"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AdminCard } from "@/components/admin/admin-card";
import { AdminLayoutColumns, AdminPage } from "@/components/admin/admin-page";
import { MoneyInput } from "@/components/admin/money-input";
import { SaveBar } from "@/components/admin/save-bar";
import { StatusBadge } from "@/components/admin/status-badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatDateTime } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import { ConfirmDialog } from "@/features/products/components/form-fields";
import { FormMessage, RadioGroup } from "@/features/settings/components/form-kit";
import type { DiscountCode, DiscountValueType } from "@/features/discounts/types";
import { discountStatus, isStripeEnforceable } from "@/features/discounts/validate";
import { discountSummary, randomDiscountCode } from "@/features/discounts/summary";
import { createDiscountAction, deleteDiscountAction, updateDiscountAction } from "@/features/discounts/server/actions";
import type { DiscountEditorData } from "@/features/discounts/server/editor-data";
import { ResourcePicker } from "./resource-picker";

export type DiscountKind = "order" | "products";

interface FormValue {
  code: string;
  valueType: DiscountValueType;
  percent: string;
  amount: number | null;
  target: "products" | "collections";
  productIds: string[];
  collectionIds: string[];
  minimum: "none" | "subtotal" | "quantity";
  minSubtotal: number | null;
  minQuantity: string;
  limitTotal: boolean;
  usageLimit: string;
  oncePerCustomer: boolean;
  startsAt: string;
  hasEnd: boolean;
  endsAt: string;
}

function toValue(d: DiscountCode | null): FormValue {
  const min = d?.minimumRequirement ?? { type: "none" as const };
  return {
    code: d?.code ?? "",
    valueType: d?.valueType ?? "percentage",
    percent: d?.valueType === "percentage" ? String(d.value) : "",
    amount: d?.valueType === "fixed_amount" ? d.value : null,
    target: d?.appliesTo.type === "products" ? "products" : "collections",
    productIds: d?.appliesTo.productIds ?? [],
    collectionIds: d?.appliesTo.collectionIds ?? [],
    minimum: min.type,
    minSubtotal: min.type === "subtotal" ? min.amount : null,
    minQuantity: min.type === "quantity" ? String(min.quantity) : "",
    limitTotal: d?.usageLimit != null,
    usageLimit: d?.usageLimit != null ? String(d.usageLimit) : "",
    oncePerCustomer: d?.oncePerCustomer ?? false,
    startsAt: d?.startsAt ?? "",
    hasEnd: Boolean(d?.endsAt),
    endsAt: d?.endsAt ?? "",
  };
}

function toInput(v: FormValue, kind: DiscountKind) {
  return {
    code: v.code,
    valueType: v.valueType,
    value: v.valueType === "percentage" ? Number(v.percent) : (v.amount ?? 0),
    appliesTo: {
      type: kind === "order" ? "all" : v.target,
      productIds: v.productIds,
      collectionIds: v.collectionIds,
    },
    minimumRequirement:
      v.minimum === "subtotal"
        ? { type: "subtotal", amount: v.minSubtotal ?? 0 }
        : v.minimum === "quantity"
          ? { type: "quantity", quantity: Number(v.minQuantity) }
          : { type: "none" },
    usageLimit: v.limitTotal ? v.usageLimit : null,
    oncePerCustomer: v.oncePerCustomer,
    startsAt: v.startsAt || new Date().toISOString(),
    endsAt: v.hasEnd ? v.endsAt || null : null,
  };
}

// datetime-local works in the browser's timezone, so it renders only after mount.
function toLocalInput(iso: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function fromLocalInput(value: string): string {
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? "" : d.toISOString();
}

function DateTimeField({ id, label, value, onChange, mounted }: { id: string; label: string; value: string; onChange: (iso: string) => void; mounted: boolean }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className="text-[13px] font-normal">
        {label}
      </Label>
      <Input
        id={id}
        type="datetime-local"
        value={mounted ? toLocalInput(value) : ""}
        onChange={(e) => onChange(fromLocalInput(e.target.value))}
      />
    </div>
  );
}

function CheckRow({ id, checked, onChange, label, children }: { id: string; checked: boolean; onChange: (v: boolean) => void; label: string; children?: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <Checkbox id={id} checked={checked} onCheckedChange={(v) => onChange(v === true)} />
        <Label htmlFor={id} className="text-sm font-normal">
          {label}
        </Label>
      </div>
      {checked && children && <div className="pl-6">{children}</div>}
    </div>
  );
}

interface DiscountFormProps extends DiscountEditorData {
  discount: DiscountCode | null;
  kind: DiscountKind;
}

export function DiscountForm({ discount, kind, products, collections, currencyCode, stripeConnected }: DiscountFormProps) {
  const router = useRouter();
  const [baseline, setBaseline] = useState(() => toValue(discount));
  const [value, setValue] = useState(baseline);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [saving, startTransition] = useTransition();
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const isNew = !discount;
  const dirty = isNew || JSON.stringify(value) !== JSON.stringify(baseline);
  const input = toInput(value, kind);
  const preview = {
    valueType: value.valueType,
    value: input.value,
    appliesTo: { type: input.appliesTo.type as "all" | "products" | "collections", productIds: value.productIds, collectionIds: value.collectionIds },
    minimumRequirement: input.minimumRequirement as DiscountCode["minimumRequirement"],
    oncePerCustomer: value.oncePerCustomer,
  };
  const status = discount ? discountStatus(discount) : null;
  const enforceable = isStripeEnforceable(preview);
  const title = kind === "order" ? "Amount off order" : "Amount off products";

  function patch(update: Partial<FormValue>) {
    setNotice("");
    setValue((v) => ({ ...v, ...update }));
  }

  function save() {
    setError("");
    startTransition(async () => {
      const result = discount ? await updateDiscountAction(discount.id, input) : await createDiscountAction(input);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      if (isNew) {
        router.replace(`/admin/discounts/${result.id}`);
        return;
      }
      setBaseline(value);
      setNotice(result.warning ?? "Discount saved.");
      router.refresh();
    });
  }

  function remove() {
    if (!discount) return;
    startTransition(async () => {
      const result = await deleteDiscountAction(discount.id);
      if (!result.ok) {
        setError(result.error);
        setDeleteOpen(false);
        return;
      }
      router.replace("/admin/discounts");
      router.refresh();
    });
  }

  let stripeNote: { tone: "ok" | "warn" | "info"; text: string };
  if (!stripeConnected) {
    stripeNote = { tone: "warn", text: "Stripe isn't connected, so this code can't be used at checkout yet. Connect Stripe in Settings → Payments." };
  } else if (!enforceable) {
    stripeNote = {
      tone: "info",
      text: "Customers apply this code with a discount link (/discount/CODE) or the cart. Stripe's own promo box can't check product, collection, quantity or once-per-customer rules.",
    };
  } else if (discount && status !== "expired" && !discount.stripePromotionCodeId && !dirty) {
    stripeNote = { tone: "warn", text: "This code couldn't be added to Stripe. It still works through your store's checkout; save again to retry." };
  } else {
    stripeNote = { tone: "ok", text: "Customers can also type this code in Stripe Checkout's promo box." };
  }

  const main = (
    <>
      <FormMessage error={error} notice={notice} />

      <AdminCard title={title} description="Discount code">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <Label htmlFor="discount-code" className="text-[13px] font-normal">
              Discount code
            </Label>
            <button
              type="button"
              className="text-[13px] text-sky-700 hover:underline dark:text-sky-400"
              onClick={() => patch({ code: randomDiscountCode() })}
            >
              Generate random code
            </button>
          </div>
          <Input
            id="discount-code"
            value={value.code}
            maxLength={50}
            onChange={(e) => patch({ code: e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, "") })}
          />
          <p className="text-xs text-muted-foreground">Customers must enter this code at checkout. Letters, numbers and dashes.</p>
        </div>
      </AdminCard>

      <AdminCard title="Discount value">
        <div className="flex flex-wrap gap-3">
          <div className="inline-flex rounded-lg border p-0.5">
            {(["percentage", "fixed_amount"] as const).map((t) => (
              <button
                key={t}
                type="button"
                aria-pressed={value.valueType === t}
                onClick={() => patch({ valueType: t })}
                className={cn(
                  "rounded-md px-3 py-1 text-sm",
                  value.valueType === t ? "bg-neutral-900 text-white dark:bg-white dark:text-neutral-900" : "text-muted-foreground",
                )}
              >
                {t === "percentage" ? "Percentage" : "Fixed amount"}
              </button>
            ))}
          </div>
          <div className="w-40">
            {value.valueType === "percentage" ? (
              <div className="relative">
                <Input
                  aria-label="Percentage off"
                  inputMode="decimal"
                  value={value.percent}
                  onChange={(e) => patch({ percent: e.target.value.replace(/[^0-9.]/g, "") })}
                  className="pr-7"
                />
                <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-sm text-muted-foreground">%</span>
              </div>
            ) : (
              <MoneyInput aria-label="Amount off" value={value.amount} currency={currencyCode} onChange={(amount) => patch({ amount })} />
            )}
          </div>
        </div>

        {kind === "products" && (
          <div className="mt-4 space-y-3 border-t pt-4">
            <p className="text-[13px] font-medium">Applies to</p>
            <RadioGroup
              name="applies-to"
              value={value.target}
              onChange={(target) => patch({ target })}
              options={[
                { value: "collections", label: "Specific collections" },
                { value: "products", label: "Specific products" },
              ]}
            />
            {value.target === "collections" ? (
              <ResourcePicker
                noun="collections"
                items={collections}
                selected={value.collectionIds}
                onChange={(collectionIds) => patch({ collectionIds })}
              />
            ) : (
              <ResourcePicker
                noun="products"
                items={products}
                selected={value.productIds}
                onChange={(productIds) => patch({ productIds })}
              />
            )}
          </div>
        )}
      </AdminCard>

      <AdminCard title="Minimum purchase requirements">
        <RadioGroup
          name="minimum"
          value={value.minimum}
          onChange={(minimum) => patch({ minimum })}
          options={[
            { value: "none", label: "No minimum requirements" },
            { value: "subtotal", label: `Minimum purchase amount (${currencyCode})` },
            { value: "quantity", label: "Minimum quantity of items" },
          ]}
        />
        {value.minimum === "subtotal" && (
          <div className="mt-2 w-48 pl-6">
            <MoneyInput aria-label="Minimum purchase amount" value={value.minSubtotal} currency={currencyCode} onChange={(minSubtotal) => patch({ minSubtotal })} />
            <p className="mt-1 text-xs text-muted-foreground">
              {kind === "products" ? "Applies only to selected items." : "Applies to the order subtotal."}
            </p>
          </div>
        )}
        {value.minimum === "quantity" && (
          <div className="mt-2 w-48 pl-6">
            <Input
              aria-label="Minimum quantity"
              inputMode="numeric"
              value={value.minQuantity}
              onChange={(e) => patch({ minQuantity: e.target.value.replace(/\D/g, "") })}
            />
          </div>
        )}
      </AdminCard>

      <AdminCard title="Customer eligibility">
        <p className="text-sm">All customers</p>
        <p className="mt-1 text-xs text-muted-foreground">
          Anyone with the code can use it. Customer segments and specific customers are coming later.
        </p>
      </AdminCard>

      <AdminCard title="Maximum discount uses">
        <div className="space-y-3">
          <CheckRow
            id="limit-total"
            checked={value.limitTotal}
            onChange={(limitTotal) => patch({ limitTotal })}
            label="Limit number of times this discount can be used in total"
          >
            <Input
              aria-label="Total usage limit"
              inputMode="numeric"
              className="w-48"
              value={value.usageLimit}
              onChange={(e) => patch({ usageLimit: e.target.value.replace(/\D/g, "") })}
            />
          </CheckRow>
          <CheckRow
            id="once-per-customer"
            checked={value.oncePerCustomer}
            onChange={(oncePerCustomer) => patch({ oncePerCustomer })}
            label="Limit to one use per customer"
          />
          {value.oncePerCustomer && (
            <p className="pl-6 text-xs text-muted-foreground">Customers must be signed in to use a once-per-customer code.</p>
          )}
        </div>
      </AdminCard>

      <AdminCard title="Active dates">
        <div className="grid gap-3 sm:grid-cols-2">
          <DateTimeField
            id="starts-at"
            label="Start date"
            value={value.startsAt || (mounted ? new Date().toISOString() : "")}
            mounted={mounted}
            onChange={(startsAt) => patch({ startsAt })}
          />
        </div>
        <div className="mt-3">
          <CheckRow id="has-end" checked={value.hasEnd} onChange={(hasEnd) => patch({ hasEnd })} label="Set end date">
            <div className="grid gap-3 sm:grid-cols-2">
              <DateTimeField id="ends-at" label="End date" value={value.endsAt} mounted={mounted} onChange={(endsAt) => patch({ endsAt })} />
            </div>
          </CheckRow>
        </div>
      </AdminCard>
    </>
  );

  const aside = (
    <>
      <AdminCard title="Summary">
        <div className="space-y-3 text-sm">
          <div className="flex items-center gap-2">
            <span className="font-semibold">{value.code || "No discount code yet"}</span>
            {status && <StatusBadge status={status} />}
          </div>
          <div>
            <p className="text-[13px] font-medium">Type</p>
            <p className="text-muted-foreground">{title}</p>
          </div>
          <div>
            <p className="text-[13px] font-medium">Details</p>
            <ul className="list-disc space-y-0.5 pl-4 text-muted-foreground">
              <li>{discountSummary(preview, currencyCode)}</li>
              <li>All customers</li>
              {value.limitTotal && value.usageLimit && <li>Limit of {value.usageLimit} uses</li>}
              {value.oncePerCustomer && <li>One use per customer</li>}
              {mounted && (
                <li>
                  Active from {formatDateTime(value.startsAt || new Date().toISOString())}
                  {value.hasEnd && value.endsAt ? ` until ${formatDateTime(value.endsAt)}` : ""}
                </li>
              )}
            </ul>
          </div>
          {discount && (
            <div>
              <p className="text-[13px] font-medium">Performance</p>
              <p className="text-muted-foreground">
                Used {discount.usageCount} time{discount.usageCount === 1 ? "" : "s"}
                {value.minimum === "subtotal" && value.minSubtotal ? ` · min. ${formatMoney(value.minSubtotal, currencyCode)}` : ""}
              </p>
            </div>
          )}
        </div>
      </AdminCard>

      <AdminCard title="Stripe">
        <p
          className={cn(
            "rounded-lg px-3 py-2 text-xs",
            stripeNote.tone === "ok" && "bg-emerald-50 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200",
            stripeNote.tone === "warn" && "bg-amber-50 text-amber-900 dark:bg-amber-950 dark:text-amber-200",
            stripeNote.tone === "info" && "bg-neutral-100 text-neutral-700 dark:bg-neutral-900 dark:text-neutral-300",
          )}
        >
          {stripeNote.text}
        </p>
      </AdminCard>
    </>
  );

  return (
    <AdminPage
      title={isNew ? "Create discount" : value.code || discount.code}
      titleMetadata={status ? <StatusBadge status={status} /> : undefined}
      backHref="/admin/discounts"
      backLabel="Discounts"
    >
      {isNew ? (
        <div className="flex justify-end">
          <Button size="sm" onClick={save} disabled={saving}>
            {saving ? "Saving…" : "Save discount"}
          </Button>
        </div>
      ) : (
        <SaveBar dirty={dirty} saving={saving} onSave={save} onDiscard={() => setValue(baseline)} />
      )}
      <AdminLayoutColumns main={main} aside={aside} />
      {discount && (
        <div className="flex justify-start border-t pt-4">
          <Button variant="destructive" size="sm" onClick={() => setDeleteOpen(true)} disabled={saving}>
            Delete discount
          </Button>
        </div>
      )}
      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title={`Delete ${discount?.code ?? "discount"}?`}
        description="Customers won't be able to use this code any more, and it's removed from Stripe. This can't be undone."
        confirmLabel="Delete"
        destructive
        pending={saving}
        onConfirm={remove}
      />
    </AdminPage>
  );
}
