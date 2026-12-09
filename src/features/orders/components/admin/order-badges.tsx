import { AdminBadge, StatusBadge } from "@/components/admin/status-badge";
import type { Order, OrderFinancialStatus, OrderFulfillmentStatus } from "@/features/orders/types";

const FULFILLMENT_BADGE = {
  unfulfilled: "unfulfilled",
  partial: "partially_fulfilled",
  fulfilled: "fulfilled",
  restocked: "restocked",
} as const satisfies Record<OrderFulfillmentStatus, string>;

export function FinancialStatusBadge({ status }: { status: OrderFinancialStatus }) {
  return <StatusBadge status={status} />;
}

export function FulfillmentStatusBadge({ status }: { status: OrderFulfillmentStatus }) {
  return <StatusBadge status={FULFILLMENT_BADGE[status]} />;
}

export function OrderStateBadges({ order }: { order: Pick<Order, "financialStatus" | "fulfillmentStatus" | "cancelledAt"> }) {
  return (
    <>
      <FinancialStatusBadge status={order.financialStatus} />
      <FulfillmentStatusBadge status={order.fulfillmentStatus} />
      {order.cancelledAt && <AdminBadge tone="neutral">Cancelled</AdminBadge>}
    </>
  );
}

export function orderCustomerName(order: Pick<Order, "shippingAddress" | "billingAddress" | "email">): string {
  const a = order.shippingAddress ?? order.billingAddress;
  return [a?.firstName, a?.lastName].filter(Boolean).join(" ") || order.email || "No customer";
}

export function itemCount(order: Pick<Order, "lineItems">): number {
  return order.lineItems.reduce((sum, l) => sum + l.quantity, 0);
}
