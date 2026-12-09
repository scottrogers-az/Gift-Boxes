import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { isAdminConfigured } from "@/lib/firebase/admin";
import { getSessionUser } from "@/features/staff/server/access";
import { canUserViewOrder, getOrder } from "@/features/orders/server/repo";
import { OrderStatus } from "@/features/orders/components/order-status";

export default async function AccountOrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getSessionUser();
  if (!user) redirect(`/login?redirect=/account/orders/${encodeURIComponent(id)}`);
  if (!isAdminConfigured()) notFound();
  const order = await getOrder(id);
  if (!order || !canUserViewOrder(order, user)) notFound();

  return (
    <div className="max-w-3xl space-y-6">
      <Link href="/account/orders" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" />
        All orders
      </Link>
      <OrderStatus order={order} />
    </div>
  );
}
