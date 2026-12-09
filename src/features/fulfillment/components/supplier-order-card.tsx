"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AdminCard } from "@/components/admin/admin-card";
import { AdminBadge, type BadgeTone } from "@/components/admin/status-badge";
import { Button } from "@/components/ui/button";
import { formatMoney } from "@/lib/money";
import { cancelSupplierOrderAction, sendSupplierOrderAction } from "@/features/fulfillment/server/order-actions";
import { FULFILLMENT_MODEL_INFO, type SupplierOrder, type SupplierOrderStatus } from "@/features/fulfillment/types";

const STATUS: Record<SupplierOrderStatus, { label: string; tone: BadgeTone }> = {
  draft: { label: "Not sent", tone: "attention" },
  submitted: { label: "Sent", tone: "info" },
  in_production: { label: "In production", tone: "info" },
  shipped: { label: "Shipped", tone: "success" },
  cancelled: { label: "Cancelled", tone: "neutral" },
  failed: { label: "Needs attention", tone: "critical" },
};

export function SupplierOrderCard({
  supplierOrder,
  orderTotal,
  currencyCode,
}: {
  supplierOrder: SupplierOrder;
  orderTotal: number;
  currencyCode: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const supplier = FULFILLMENT_MODEL_INFO[supplierOrder.provider].supplier;
  const status = STATUS[supplierOrder.status] ?? STATUS.draft;
  const canSend = supplierOrder.status === "draft" || supplierOrder.status === "failed";
  // A paid CJ order and anything in production can only be cancelled with the supplier's support team.
  const paidAtCj = supplierOrder.provider === "cj" && supplierOrder.status === "submitted" && !supplierOrder.test;
  const canCancel =
    supplierOrder.status !== "shipped" &&
    supplierOrder.status !== "cancelled" &&
    supplierOrder.status !== "in_production" &&
    !paidAtCj;

  function run(task: () => Promise<{ ok: boolean; error?: string }>, confirmText?: string) {
    if (confirmText && !confirm(confirmText)) return;
    setError("");
    startTransition(async () => {
      try {
        const result = await task();
        if (!result.ok) setError(result.error ?? "Something went wrong.");
      } catch {
        setError("Something went wrong. Try again.");
      }
      router.refresh();
    });
  }

  return (
    <AdminCard
      title={supplier ?? "Supplier"}
      actions={
        <div className="flex gap-1.5">
          {supplierOrder.test && <AdminBadge tone="info">Test mode</AdminBadge>}
          <AdminBadge tone={status.tone}>{status.label}</AdminBadge>
        </div>
      }
    >
      <dl className="grid gap-x-8 gap-y-1.5 text-[13px] sm:grid-cols-2">
        {supplierOrder.externalOrderId && (
          <div className="flex justify-between gap-4 sm:justify-start">
            <dt className="text-muted-foreground">{supplier} order</dt>
            <dd className="font-mono">{supplierOrder.externalOrderId}</dd>
          </div>
        )}
        {supplierOrder.cost !== null && (
          <div className="flex justify-between gap-4 sm:justify-start">
            <dt className="text-muted-foreground">Supplier cost</dt>
            <dd>
              {formatMoney(supplierOrder.cost, supplierOrder.costCurrency ?? "USD")}
              {supplierOrder.costCurrency === currencyCode &&
                ` · margin ${formatMoney(orderTotal - supplierOrder.cost, currencyCode)}`}
            </dd>
          </div>
        )}
        {supplierOrder.trackingNumber && (
          <div className="flex justify-between gap-4 sm:justify-start">
            <dt className="text-muted-foreground">Tracking</dt>
            <dd>
              {supplierOrder.trackingUrl ? (
                <a href={supplierOrder.trackingUrl} target="_blank" rel="noreferrer" className="underline">
                  {supplierOrder.trackingNumber}
                </a>
              ) : (
                supplierOrder.trackingNumber
              )}
            </dd>
          </div>
        )}
      </dl>

      {supplierOrder.status === "draft" && !supplierOrder.externalOrderId && (
        <p className="mt-3 text-xs text-muted-foreground">
          Sending charges your {supplier} {supplierOrder.provider === "cj" ? "wallet" : "card"}
          {supplierOrder.test ? " (test mode: nothing is charged)" : ""}.
        </p>
      )}
      {(supplierOrder.error || error) && (
        <p className="mt-3 rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive">{error || supplierOrder.error}</p>
      )}

      {(canSend || canCancel) && (
        <div className="mt-4 flex flex-wrap gap-2">
          {canSend && (
            <Button size="sm" disabled={pending} onClick={() => run(() => sendSupplierOrderAction(supplierOrder.orderId))}>
              {pending ? "Working…" : supplierOrder.status === "failed" ? "Retry" : `Send to ${supplier}`}
            </Button>
          )}
          {canCancel && (
            <Button
              size="sm"
              variant="outline"
              disabled={pending}
              onClick={() =>
                run(
                  () => cancelSupplierOrderAction(supplierOrder.orderId),
                  supplierOrder.externalOrderId
                    ? `Cancel this order at ${supplier}?`
                    : "Close this supplier order without sending it?",
                )
              }
            >
              {supplierOrder.externalOrderId ? "Cancel at supplier" : "Don't send"}
            </Button>
          )}
        </div>
      )}
    </AdminCard>
  );
}
