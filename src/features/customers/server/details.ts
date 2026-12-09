import "server-only";

import type { Customer } from "@/features/customers/types";
import type { Order } from "@/features/orders/types";
import { getCustomer } from "@/features/customers/server/repo";
import { listCustomerOrders } from "@/features/orders/server/repo";

/** A customer with their orders, newest first. Callers authorize (`customers` permission). */
export async function getCustomerWithOrders(id: string): Promise<{ customer: Customer; orders: Order[] } | null> {
  const customer = await getCustomer(id);
  if (!customer) return null;
  return { customer, orders: await listCustomerOrders(customer.id) };
}
