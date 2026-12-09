"use client";

import { useState, useTransition } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ExternalLink, ImageIcon, Truck } from "lucide-react";
import { AdminCard, AdminCardSection } from "@/components/admin/admin-card";
import { AdminLayoutColumns, AdminPage } from "@/components/admin/admin-page";
import { AddressLines, sameAddress } from "@/components/admin/address-lines";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { SupplierOrderCard } from "@/features/fulfillment/components/supplier-order-card";
import type { SupplierOrder } from "@/features/fulfillment/types";
import { fulfillmentBlocker } from "@/features/orders/constants";
import { formatDateTime } from "@/lib/dates";
import { imageProps } from "@/lib/images";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import { TagInput } from "@/features/products/components/form-fields";
import type { ActionResult } from "@/features/settings/action-result";
import type { Order } from "@/features/orders/types";
import {
  addOrderNoteAction,
  fulfillOrderAction,
  refundOrderAction,
  setOrderNoteAction,
  setOrderTagsAction,
} from "@/features/orders/server/actions";
import { FinancialStatusBadge, FulfillmentStatusBadge, OrderStateBadges, itemCount, orderCustomerName } from "./order-badges";
import { FulfillDialog, RefundDialog } from "./order-dialogs";

const PAID_STATUSES = new Set(["paid", "partially_refunded", "refunded"]);

function Row({ label, detail, value, strong }: { label: string; detail?: string; value: string; strong?: boolean }) {
  return (
    <div className={cn("flex items-baseline gap-3 py-1 text-sm", strong && "font-semibold")}>
      <span className="w-28 shrink-0">{label}</span>
      <span className="min-w-0 flex-1 truncate text-muted-foreground">{detail}</span>
      <span className="text-right whitespace-nowrap">{value}</span>
    </div>
  );
}

function Notice({ message }: { message: { tone: "ok" | "error"; text: string } | null }) {
  if (!message) return null;
  return (
    <p
      role="status"
      className={
        message.tone === "ok"
          ? "rounded-lg bg-emerald-50 px-4 py-2 text-sm text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200"
          : "rounded-lg bg-destructive/10 px-4 py-2 text-sm text-destructive"
      }
    >
      {message.text}
    </p>
  );
}

export function OrderDetail({
  order,
  timeZone,
  supplierOrder = null,
}: {
  order: Order;
  timeZone: string;
  supplierOrder?: SupplierOrder | null;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [dialog, setDialog] = useState<"fulfill" | "refund" | null>(null);
  const [dialogError, setDialogError] = useState("");
  const [comment, setComment] = useState("");
  const [editingNote, setEditingNote] = useState(false);
  const [note, setNote] = useState(order.note ?? "");
  const [tags, setTags] = useState(order.tags);

  const money = (minor: number) => formatMoney(minor, order.currencyCode);
  const toFulfill = order.lineItems.filter((l) => l.fulfillableQuantity > 0);
  const unfulfilledCount = toFulfill.reduce((sum, l) => sum + l.fulfillableQuantity, 0);
  const canFulfill = !order.cancelledAt && unfulfilledCount > 0;
  const fulfillBlocked = canFulfill ? fulfillmentBlocker(order) : null;
  const refundable = order.totals.total - order.totals.refunded;
  const canRefund = Boolean(order.stripePaymentIntentId || order.paypalCaptureId) && refundable > 0 && PAID_STATUSES.has(order.financialStatus);
  const paid = PAID_STATUSES.has(order.financialStatus) ? order.totals.total : 0;
  const discountCodes = order.discountApplications.map((d) => d.code ?? d.title).join(", ");
  const tagsDirty = JSON.stringify(tags) !== JSON.stringify(order.tags);
  const statusUrl = `/orders/${order.id}?key=${order.statusToken}`;

  function run(task: () => Promise<ActionResult>, success: string, after?: () => void) {
    setMessage(null);
    setDialogError("");
    startTransition(async () => {
      const result = await task();
      if (!result.ok) {
        if (dialog) setDialogError(result.error);
        else setMessage({ tone: "error", text: result.error });
        return;
      }
      setDialog(null);
      setMessage({ tone: "ok", text: success });
      after?.();
      router.refresh();
    });
  }

  function openDialog(kind: "fulfill" | "refund") {
    setDialogError("");
    setDialog(kind);
  }

  const main = (
    <>
      <Notice message={message} />

      <AdminCard
        title={
          <span className="flex items-center gap-2">
            <FulfillmentStatusBadge status={order.fulfillmentStatus} />
            {unfulfilledCount > 0 && <span className="text-muted-foreground">({unfulfilledCount})</span>}
          </span>
        }
        padded={false}
      >
        <ul className="divide-y border-t">
          {order.lineItems.map((line) => (
            <li key={line.id} className="flex items-center gap-3 px-4 py-3">
              <span className="relative flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-md border bg-neutral-50 dark:bg-neutral-900">
                {line.imageSrc ? (
                  <Image {...imageProps(line.imageSrc)} alt="" fill className="object-cover" sizes="48px" />
                ) : (
                  <ImageIcon className="size-4 text-muted-foreground" />
                )}
              </span>
              <div className="min-w-0 flex-1 text-sm">
                {line.productId ? (
                  <Link href={`/admin/products/${line.productId}`} className="font-medium text-sky-700 hover:underline dark:text-sky-400">
                    {line.title}
                  </Link>
                ) : (
                  <span className="font-medium">{line.title}</span>
                )}
                {line.variantTitle && <p className="text-xs text-muted-foreground">{line.variantTitle}</p>}
                {line.sku && <p className="text-xs text-muted-foreground">SKU: {line.sku}</p>}
                {line.quantityBreak && (
                  <p className="text-xs text-muted-foreground">
                    Quantity break: {line.quantityBreak.percentOff}% off {money(line.quantityBreak.originalPrice)}
                  </p>
                )}
              </div>
              <span className="text-sm whitespace-nowrap text-muted-foreground">
                {money(line.price)} × {line.quantity}
              </span>
              <span className="w-24 text-right text-sm whitespace-nowrap">{money(line.price * line.quantity)}</span>
            </li>
          ))}
        </ul>
        {canFulfill && (
          <div className="flex items-center justify-end gap-3 border-t px-4 py-3">
            {fulfillBlocked && <p className="text-xs text-muted-foreground">{fulfillBlocked}</p>}
            <Button
              size="sm"
              variant={supplierOrder && supplierOrder.status !== "cancelled" ? "outline" : "default"}
              onClick={() => openDialog("fulfill")}
              disabled={pending || fulfillBlocked !== null}
            >
              {supplierOrder && supplierOrder.status !== "cancelled" ? "Fulfill manually" : "Fulfill items"}
            </Button>
          </div>
        )}
      </AdminCard>

      {supplierOrder && (
        <SupplierOrderCard supplierOrder={supplierOrder} orderTotal={order.totals.total} currencyCode={order.currencyCode} />
      )}

      {order.fulfillments.length > 0 && (
        <AdminCard title="Fulfillments">
          <ul className="space-y-3">
            {order.fulfillments.map((f) => (
              <li key={f.id} className="flex items-start gap-3 text-sm">
                <Truck className="mt-0.5 size-4 text-muted-foreground" />
                <div className="min-w-0 flex-1">
                  <p>
                    {f.lineItems.reduce((n, l) => n + l.quantity, 0)} items fulfilled on{" "}
                    {formatDateTime(f.createdAt, timeZone)}
                  </p>
                  {f.trackingNumber ? (
                    <p className="text-muted-foreground">
                      {f.trackingCompany ? `${f.trackingCompany} ` : ""}
                      {f.trackingUrl ? (
                        <a href={f.trackingUrl} target="_blank" rel="noreferrer" className="text-sky-700 hover:underline dark:text-sky-400">
                          {f.trackingNumber}
                        </a>
                      ) : (
                        f.trackingNumber
                      )}
                    </p>
                  ) : (
                    <p className="text-muted-foreground">No tracking information</p>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </AdminCard>
      )}

      <AdminCard
        title={<FinancialStatusBadge status={order.financialStatus} />}
        actions={
          canRefund ? (
            <Button size="sm" variant="outline" onClick={() => openDialog("refund")} disabled={pending}>
              Refund
            </Button>
          ) : undefined
        }
      >
        <div className="divide-y">
          <div className="pb-2">
            <Row label="Subtotal" detail={`${itemCount(order)} items`} value={money(order.totals.subtotal)} />
            {order.totals.discounts > 0 && (
              <Row label="Discount" detail={discountCodes} value={`−${money(order.totals.discounts)}`} />
            )}
            <Row
              label="Shipping"
              detail={order.shippingLines.map((s) => s.title).join(", ")}
              value={money(order.totals.shipping)}
            />
            <Row label="Taxes" detail={order.taxLines.map((t) => t.title).join(", ")} value={money(order.totals.tax)} />
            <Row label="Total" value={money(order.totals.total)} strong />
          </div>
          <div className="pt-2">
            <Row label="Paid" value={money(paid)} />
            {order.totals.refunded > 0 && <Row label="Refunded" value={`−${money(order.totals.refunded)}`} />}
            <Row label="Net payment" value={money(paid - order.totals.refunded)} strong />
          </div>
        </div>
      </AdminCard>

      <AdminCard title="Timeline">
        <div className="space-y-2">
          <Textarea
            aria-label="Leave a comment"
            placeholder="Leave a comment…"
            value={comment}
            rows={2}
            onChange={(e) => setComment(e.target.value)}
          />
          <div className="flex justify-end">
            <Button
              size="sm"
              variant="outline"
              disabled={pending || !comment.trim()}
              onClick={() => run(() => addOrderNoteAction(order.id, comment), "Comment posted.", () => setComment(""))}
            >
              Post
            </Button>
          </div>
        </div>
        <ol className="mt-4 space-y-3 border-l pl-4">
          {[...order.timeline].reverse().map((event) => (
            <li key={event.id} className="relative text-sm">
              <span
                aria-hidden
                className={cn(
                  "absolute top-1.5 -left-[21px] size-2.5 rounded-full border-2 border-card",
                  event.type === "note" && event.actor === "staff" ? "bg-sky-500" : "bg-neutral-400",
                )}
              />
              <p className="break-words whitespace-pre-line">{event.message}</p>
              <p className="text-xs text-muted-foreground">
                {formatDateTime(event.createdAt, timeZone)}
                {event.actor === "staff" ? " · Staff" : ""}
              </p>
            </li>
          ))}
        </ol>
      </AdminCard>
    </>
  );

  const aside = (
    <>
      <AdminCard
        title="Notes"
        actions={
          !editingNote && (
            <Button size="xs" variant="ghost" onClick={() => setEditingNote(true)}>
              Edit
            </Button>
          )
        }
      >
        {editingNote ? (
          <div className="space-y-2">
            <Textarea aria-label="Order note" value={note} rows={3} onChange={(e) => setNote(e.target.value)} />
            <div className="flex justify-end gap-2">
              <Button
                size="xs"
                variant="outline"
                onClick={() => {
                  setNote(order.note ?? "");
                  setEditingNote(false);
                }}
              >
                Cancel
              </Button>
              <Button
                size="xs"
                disabled={pending}
                onClick={() => run(() => setOrderNoteAction(order.id, note), "Note saved.", () => setEditingNote(false))}
              >
                Save
              </Button>
            </div>
          </div>
        ) : (
          <p className="text-sm whitespace-pre-line text-muted-foreground">{order.note || "No notes from customer"}</p>
        )}
      </AdminCard>

      <AdminCard title="Customer" padded={false}>
        <AdminCardSection>
          {order.customerId ? (
            <Link
              href={`/admin/customers/${order.customerId}`}
              className="text-sm font-medium text-sky-700 hover:underline dark:text-sky-400"
            >
              {orderCustomerName(order)}
            </Link>
          ) : (
            <p className="text-sm">{orderCustomerName(order)}</p>
          )}
        </AdminCardSection>
        <AdminCardSection title="Contact information">
          {order.email ? (
            <a href={`mailto:${order.email}`} className="block truncate text-sm text-sky-700 hover:underline dark:text-sky-400">
              {order.email}
            </a>
          ) : (
            <p className="text-sm text-muted-foreground">No email provided</p>
          )}
          <p className="text-sm text-muted-foreground">{order.phone || "No phone number"}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {order.buyerAcceptsMarketing ? "Subscribed to email marketing" : "Not subscribed to email marketing"}
          </p>
        </AdminCardSection>
        <AdminCardSection title="Shipping address">
          <AddressLines address={order.shippingAddress} />
        </AdminCardSection>
        <AdminCardSection title="Billing address">
          {sameAddress(order.shippingAddress, order.billingAddress) ? (
            <p className="text-sm text-muted-foreground">Same as shipping address</p>
          ) : (
            <AddressLines address={order.billingAddress} />
          )}
        </AdminCardSection>
      </AdminCard>

      <AdminCard title="Tags">
        <TagInput id="order-tags" value={tags} onChange={setTags} placeholder="Add a tag" />
        {tagsDirty && (
          <div className="mt-2 flex justify-end gap-2">
            <Button size="xs" variant="outline" onClick={() => setTags(order.tags)}>
              Cancel
            </Button>
            <Button size="xs" disabled={pending} onClick={() => run(() => setOrderTagsAction(order.id, tags), "Tags saved.")}>
              Save
            </Button>
          </div>
        )}
      </AdminCard>
    </>
  );

  return (
    <AdminPage
      title={order.name}
      titleMetadata={<OrderStateBadges order={order} />}
      subtitle={`${formatDateTime(order.createdAt, timeZone)} from Online Store`}
      backHref="/admin/orders"
      backLabel="Orders"
      secondaryActions={
        <>
          {canRefund && (
            <Button size="sm" variant="outline" onClick={() => openDialog("refund")} disabled={pending}>
              Refund
            </Button>
          )}
          <Button
            size="sm"
            variant="outline"
            render={<a href={statusUrl} target="_blank" rel="noreferrer" />}
            nativeButton={false}
          >
            Order status page
            <ExternalLink />
          </Button>
        </>
      }
    >
      <AdminLayoutColumns main={main} aside={aside} />

      {dialog === "fulfill" && (
        <FulfillDialog
          open
          onOpenChange={(open) => !open && setDialog(null)}
          pending={pending}
          error={dialogError}
          itemCount={unfulfilledCount}
          canEmail={Boolean(order.email)}
          onSubmit={(input) => run(() => fulfillOrderAction(order.id, input), "Items fulfilled.")}
        />
      )}
      {dialog === "refund" && (
        <RefundDialog
          open
          // Kept open while a refund is in flight, so its outcome (and retry id) isn't lost.
          onOpenChange={(open) => !open && !pending && setDialog(null)}
          pending={pending}
          error={dialogError}
          refundable={refundable}
          currencyCode={order.currencyCode}
          canRestock={!order.cancelledAt}
          onSubmit={(input) => run(() => refundOrderAction(order.id, input), "Refund issued.")}
        />
      )}
    </AdminPage>
  );
}
