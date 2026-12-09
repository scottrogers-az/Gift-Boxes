import Image from "next/image";
import Link from "next/link";
import { imageProps } from "@/lib/images";
import { CheckCircle2, Package, Truck, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { claimQuery } from "@/features/orders/claim";
import { formatMoney } from "@/lib/money";
import type { MailingAddress } from "@/features/shared/types";
import type { Order } from "@/features/orders/types";
import { financialStatusLabel, fulfillmentStatusLabel } from "@/features/orders/labels";

function AddressBlock({ title, address }: { title: string; address: MailingAddress | null }) {
  if (!address) return null;
  const lines = [
    [address.firstName, address.lastName].filter(Boolean).join(" "),
    address.company,
    address.address1,
    address.address2,
    [address.city, address.province, address.zip].filter(Boolean).join(" "),
    address.country,
  ].filter(Boolean);
  return (
    <div>
      <h3 className="text-sm font-semibold">{title}</h3>
      <address className="mt-1 text-sm text-muted-foreground not-italic">
        {lines.map((line, i) => (
          <span key={i} className="block">
            {line}
          </span>
        ))}
      </address>
    </div>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={strong ? "flex justify-between text-base font-semibold" : "flex justify-between text-sm"}>
      <span className={strong ? undefined : "text-muted-foreground"}>{label}</span>
      <span>{value}</span>
    </div>
  );
}

function AccountPrompt({ order }: { order: Order }) {
  const claim = claimQuery({ orderId: order.id, key: order.statusToken });
  return (
    <div className="flex flex-col gap-4 rounded-lg border p-4 sm:flex-row sm:items-center">
      <UserRound className="h-5 w-5 shrink-0 text-muted-foreground" />
      <div className="flex-1">
        <p className="text-sm font-medium">Track this order in your account</p>
        <p className="text-sm text-muted-foreground">
          Create an account with {order.email} to see this order and future orders in one place.
        </p>
      </div>
      <div className="flex gap-2">
        <Button render={<Link href={`/signup${claim}`} />} nativeButton={false} size="sm">
          Create account
        </Button>
        <Button render={<Link href={`/login${claim}`} />} nativeButton={false} size="sm" variant="outline">
          Log in
        </Button>
      </div>
    </div>
  );
}

export function OrderStatus({
  order,
  thankYou = false,
  accountPrompt = false,
}: {
  order: Order;
  thankYou?: boolean;
  /** Offer a guest an account this order gets linked to. */
  accountPrompt?: boolean;
}) {
  const money = (minor: number) => formatMoney(minor, order.currencyCode);
  const firstName = (order.shippingAddress ?? order.billingAddress)?.firstName;
  const shipped = order.fulfillments.filter((f) => f.status === "success");
  const discountCodes = order.discountApplications.map((d) => d.code).filter(Boolean).join(", ");

  return (
    <div className="space-y-8">
      <div className="flex items-start gap-3">
        <CheckCircle2 className="mt-1 h-8 w-8 shrink-0 text-primary" />
        <div>
          <p className="text-sm text-muted-foreground">Order {order.name}</p>
          <h1 className="text-2xl font-semibold tracking-tight">
            {thankYou ? `Thank you${firstName ? `, ${firstName}` : ""}!` : "Order details"}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Placed {new Date(order.createdAt).toLocaleDateString(undefined, { dateStyle: "long" })}
            {order.email ? ` · Confirmation sent to ${order.email}` : ""}
          </p>
        </div>
      </div>

      {accountPrompt && order.email && <AccountPrompt order={order} />}

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex items-center gap-3 rounded-lg border p-4">
          <Package className="h-5 w-5 text-muted-foreground" />
          <div>
            <p className="text-xs text-muted-foreground">Payment</p>
            <p className="text-sm font-medium">{financialStatusLabel(order.financialStatus)}</p>
          </div>
        </div>
        <div className="flex items-center gap-3 rounded-lg border p-4">
          <Truck className="h-5 w-5 text-muted-foreground" />
          <div>
            <p className="text-xs text-muted-foreground">Delivery</p>
            <p className="text-sm font-medium">{fulfillmentStatusLabel(order.fulfillmentStatus)}</p>
          </div>
        </div>
      </div>

      {shipped.map((f) =>
        f.trackingNumber || f.trackingUrl ? (
          <div key={f.id} className="rounded-lg border p-4 text-sm">
            <p className="font-medium">Your order is on the way</p>
            <p className="text-muted-foreground">
              {[f.trackingCompany, f.trackingNumber].filter(Boolean).join(" · ")}
            </p>
            {f.trackingUrl && (
              <a href={f.trackingUrl} target="_blank" rel="noopener noreferrer" className="mt-1 inline-block font-medium underline underline-offset-4">
                Track shipment
              </a>
            )}
          </div>
        ) : null,
      )}

      <div className="rounded-lg border">
        <ul className="divide-y">
          {order.lineItems.map((line) => (
            <li key={line.id} className="flex items-center gap-4 p-4">
              <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-md bg-muted">
                {line.imageSrc && (
                  <Image {...imageProps(line.imageSrc)} alt={line.title} fill className="object-cover" sizes="64px" />
                )}
                <span className="absolute -top-0 -right-0 rounded-bl-md bg-foreground/80 px-1.5 text-[11px] font-medium text-background">
                  {line.quantity}
                </span>
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{line.title}</p>
                {line.variantTitle && <p className="text-xs text-muted-foreground">{line.variantTitle}</p>}
              </div>
              <p className="text-sm font-medium">{money(line.price * line.quantity)}</p>
            </li>
          ))}
        </ul>
        <div className="space-y-2 border-t p-4">
          <Row label="Subtotal" value={money(order.totals.subtotal)} />
          {order.totals.discounts > 0 && (
            <Row label={discountCodes ? `Discount (${discountCodes})` : "Discount"} value={`-${money(order.totals.discounts)}`} />
          )}
          {order.shippingLines.length > 0 && (
            <Row label={`Shipping · ${order.shippingLines[0].title}`} value={money(order.totals.shipping)} />
          )}
          {order.totals.tax > 0 && <Row label="Taxes" value={money(order.totals.tax)} />}
          <Row label="Total" value={money(order.totals.total)} strong />
          {order.totals.refunded > 0 && <Row label="Refunded" value={`-${money(order.totals.refunded)}`} />}
        </div>
      </div>

      <div className="grid gap-6 sm:grid-cols-2">
        <AddressBlock title="Shipping address" address={order.shippingAddress} />
        <AddressBlock title="Billing address" address={order.billingAddress} />
      </div>
    </div>
  );
}
