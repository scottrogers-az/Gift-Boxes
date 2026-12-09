import type { Metadata } from "next";
import { requireStorefrontPreview } from "@/lib/storefront/preview";
import { storeHomeHref } from "@/lib/storefront/home-href";
import { DISCOUNT_CODE_RE } from "@/features/discounts/validate";
import { ApplyDiscountLink } from "@/features/discounts/components/apply-discount-link";

export const metadata: Metadata = { robots: { index: false, follow: false } };

function safeRedirect(value: string | undefined): string {
  return value && value.startsWith("/") && !value.startsWith("//") && !value.startsWith("/\\") ? value : storeHomeHref();
}

export default async function DiscountLinkPage({
  params,
  searchParams,
}: {
  params: Promise<{ code: string }>;
  searchParams: Promise<{ redirect?: string }>;
}) {
  await requireStorefrontPreview();
  const [{ code }, { redirect }] = await Promise.all([params, searchParams]);
  const decoded = code.trim();
  const target = safeRedirect(redirect);
  return (
    <div className="flex min-h-[50vh] items-center justify-center text-sm text-muted-foreground">
      <ApplyDiscountLink code={DISCOUNT_CODE_RE.test(decoded) ? decoded : null} redirectTo={target} />
      Applying discount…
    </div>
  );
}
