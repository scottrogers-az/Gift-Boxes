import Link from "next/link";
import { requireStorefrontPreview } from "@/lib/storefront/preview";
import { storeHomeHref } from "@/lib/storefront/home-href";
import { verifyEmailLink } from "@/lib/signed-link";
import { isAdminConfigured } from "@/lib/firebase/admin";
import { getCheckout } from "@/features/checkout/server/checkouts";
import { StorefrontLayout } from "@/components/storefront/storefront-layout";
import { RestoreCart } from "@/features/email/components/restore-cart";

export const dynamic = "force-dynamic";

/** The abandoned checkout email's link: puts the checkout's items back in the cart. */
export default async function RecoverCartPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ k?: string }>;
}) {
  await requireStorefrontPreview();
  const [{ id }, { k }] = await Promise.all([params, searchParams]);
  const valid = Boolean(k && isAdminConfigured() && verifyEmailLink("recover", id, k));
  const checkout = valid ? await getCheckout(id) : null;

  if (!checkout || checkout.status === "completed") {
    return (
      <StorefrontLayout>
        <div className="mx-auto max-w-lg px-4 py-16 text-center sm:py-24">
          <h1 className="h2">{checkout ? "This order is complete" : "Cart link not valid"}</h1>
          <p className="mt-4 text-muted-foreground">
            {checkout ? "Thanks! This checkout was already completed." : "This link has expired or isn't valid."}
          </p>
          <p className="mt-4">
            <Link href={storeHomeHref()} className="text-sm underline underline-offset-4">
              Continue shopping
            </Link>
          </p>
        </div>
      </StorefrontLayout>
    );
  }
  return (
    <RestoreCart
      lines={checkout.lines.map((l) => ({
        productId: l.productId,
        variantId: l.variantId,
        handle: l.handle,
        title: l.title,
        variantTitle: l.variantTitle,
        price: l.price,
        image: l.imageSrc,
        quantity: l.quantity,
      }))}
    />
  );
}
