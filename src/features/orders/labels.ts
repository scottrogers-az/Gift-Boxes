import type { OrderFinancialStatus, OrderFulfillmentStatus } from "@/features/orders/types";

const FINANCIAL: Record<OrderFinancialStatus, string> = {
  pending: "Payment pending",
  authorized: "Authorized",
  paid: "Paid",
  partially_paid: "Partially paid",
  partially_refunded: "Partially refunded",
  refunded: "Refunded",
  voided: "Voided",
};

const FULFILLMENT: Record<OrderFulfillmentStatus, string> = {
  unfulfilled: "Preparing your order",
  partial: "Partially shipped",
  fulfilled: "Shipped",
  restocked: "Cancelled",
};

export function financialStatusLabel(status: OrderFinancialStatus): string {
  return FINANCIAL[status] ?? status;
}

export function fulfillmentStatusLabel(status: OrderFulfillmentStatus): string {
  return FULFILLMENT[status] ?? status;
}
