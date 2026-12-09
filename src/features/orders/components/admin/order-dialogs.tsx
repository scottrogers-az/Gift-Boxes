"use client";

import { useState } from "react";
import { MoneyInput } from "@/components/admin/money-input";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { formatMoney, type MinorUnits } from "@/lib/money";
import type { FulfillOrderInput, RefundOrderInput } from "@/features/orders/server/actions";

interface DialogBaseProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  pending: boolean;
  error: string;
}

function CheckRow({ id, checked, onChange, label }: { id: string; checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <div className="flex items-center gap-2">
      <Checkbox id={id} checked={checked} onCheckedChange={(v) => onChange(v === true)} />
      <Label htmlFor={id} className="text-sm font-normal">
        {label}
      </Label>
    </div>
  );
}

function DialogError({ error }: { error: string }) {
  if (!error) return null;
  return (
    <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
      {error}
    </p>
  );
}

export function FulfillDialog({
  open,
  onOpenChange,
  pending,
  error,
  itemCount,
  canEmail,
  onSubmit,
}: DialogBaseProps & { itemCount: number; canEmail: boolean; onSubmit: (input: FulfillOrderInput) => void }) {
  const [trackingNumber, setTrackingNumber] = useState("");
  const [trackingCompany, setTrackingCompany] = useState("");
  const [trackingUrl, setTrackingUrl] = useState("");
  const [notifyCustomer, setNotifyCustomer] = useState(canEmail);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Fulfill items</DialogTitle>
          <DialogDescription>
            Mark {itemCount} item{itemCount === 1 ? "" : "s"} as fulfilled. Add tracking so the customer can follow the
            delivery.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="tracking-number" className="text-[13px] font-normal">
                Tracking number
              </Label>
              <Input id="tracking-number" value={trackingNumber} onChange={(e) => setTrackingNumber(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tracking-company" className="text-[13px] font-normal">
                Shipping carrier
              </Label>
              <Input
                id="tracking-company"
                value={trackingCompany}
                placeholder="e.g. UPS"
                onChange={(e) => setTrackingCompany(e.target.value)}
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="tracking-url" className="text-[13px] font-normal">
              Tracking URL
            </Label>
            <Input
              id="tracking-url"
              type="url"
              value={trackingUrl}
              placeholder="https://"
              onChange={(e) => setTrackingUrl(e.target.value)}
            />
          </div>
          {canEmail && (
            <CheckRow
              id="notify-customer"
              checked={notifyCustomer}
              onChange={setNotifyCustomer}
              label="Send shipping details to your customer now"
            />
          )}
          <DialogError error={error} />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
            Cancel
          </Button>
          <Button
            disabled={pending}
            onClick={() =>
              onSubmit({ trackingNumber, trackingCompany, trackingUrl, notifyCustomer: canEmail && notifyCustomer })
            }
          >
            {pending ? "Fulfilling…" : "Fulfill items"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function RefundDialog({
  open,
  onOpenChange,
  pending,
  error,
  refundable,
  currencyCode,
  canRestock,
  onSubmit,
}: DialogBaseProps & {
  refundable: MinorUnits;
  currencyCode: string;
  canRestock: boolean;
  onSubmit: (input: RefundOrderInput) => void;
}) {
  const [amount, setAmount] = useState<MinorUnits | null>(refundable);
  // The dialog mounts fresh each time it opens; retries from this dialog reuse the id so Stripe can't refund twice.
  const [operationId] = useState(() => crypto.randomUUID());
  const [restock, setRestock] = useState(false);
  const [reason, setReason] = useState("");
  const valid = amount !== null && amount > 0 && amount <= refundable;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Refund</DialogTitle>
          <DialogDescription>
            Refunds go back to the original payment method through Stripe. Up to{" "}
            {formatMoney(refundable, currencyCode)} can be refunded.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="refund-amount" className="text-[13px] font-normal">
              Refund amount
            </Label>
            <MoneyInput id="refund-amount" value={amount} currency={currencyCode} onChange={setAmount} />
          </div>
          {canRestock && (
            <CheckRow id="refund-restock" checked={restock} onChange={setRestock} label="Restock all items" />
          )}
          <div className="space-y-1.5">
            <Label htmlFor="refund-reason" className="text-[13px] font-normal">
              Reason for refund
            </Label>
            <Textarea id="refund-reason" value={reason} onChange={(e) => setReason(e.target.value)} rows={2} />
            <p className="text-xs text-muted-foreground">Only you and your staff can see this.</p>
          </div>
          <DialogError error={error} />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
            Cancel
          </Button>
          <Button disabled={pending || !valid} onClick={() => amount !== null && onSubmit({ amount, restock, reason, operationId })}>
            {pending ? "Refunding…" : `Refund ${formatMoney(valid ? amount : 0, currencyCode)}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
