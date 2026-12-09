import Link from "next/link";
import Image from "next/image";
import { imageProps } from "@/lib/images";
import { redirect } from "next/navigation";
import { ShoppingBag } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatMoney } from "@/lib/money";
import { isAdminConfigured } from "@/lib/firebase/admin";
import { getSessionUser } from "@/features/staff/server/access";
import { listOrdersForUser } from "@/features/orders/server/repo";
import { financialStatusLabel, fulfillmentStatusLabel } from "@/features/orders/labels";

export default async function OrdersPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login?redirect=/account/orders");
  const orders = isAdminConfigured() ? await listOrdersForUser(user) : [];

  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">My Orders</h2>
        <p className="text-muted-foreground">
          {orders.length === 0
            ? "Your recent purchases will appear here."
            : `${orders.length} ${orders.length === 1 ? "order" : "orders"}`}
        </p>
        {!user.emailVerified && (
          <p className="mt-1 text-xs text-muted-foreground">
            Orders placed as a guest show here once your email address is verified.
          </p>
        )}
      </div>

      {orders.length === 0 ? (
        <div className="flex min-h-[40vh] flex-col items-center justify-center rounded-xl border border-dashed text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-muted">
            <ShoppingBag className="h-6 w-6 text-muted-foreground" />
          </div>
          <p className="mt-4 text-base font-semibold">No orders yet</p>
          <p className="mt-1 text-sm text-muted-foreground">Once you make a purchase, it&apos;ll show up here.</p>
          <Button render={<Link href="/products" />} nativeButton={false} className="mt-4" size="sm">
            Start shopping
          </Button>
        </div>
      ) : (
        <ul className="space-y-3">
          {orders.map((order) => {
            const first = order.lineItems[0];
            const more = order.lineItems.length - 1;
            return (
              <li key={order.id}>
                <Link
                  href={`/account/orders/${order.id}`}
                  className="flex items-center gap-4 rounded-xl border bg-card p-4 transition-colors hover:bg-muted/40"
                >
                  <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-md bg-muted">
                    {first?.imageSrc ? (
                      <Image {...imageProps(first.imageSrc)} alt={first.title} fill className="object-cover" sizes="64px" />
                    ) : (
                      <div className="flex h-full items-center justify-center">
                        <ShoppingBag className="h-6 w-6 text-muted-foreground" />
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold">Order {order.name}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {first?.title}
                      {more > 0 ? ` and ${more} more` : ""}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {new Date(order.createdAt).toLocaleDateString(undefined, { dateStyle: "medium" })} ·{" "}
                      {financialStatusLabel(order.financialStatus)} · {fulfillmentStatusLabel(order.fulfillmentStatus)}
                    </p>
                  </div>
                  <p className="text-sm font-semibold">{formatMoney(order.totals.total, order.currencyCode)}</p>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
