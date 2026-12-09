import Link from "next/link";
import { requireStorefrontPreview } from "@/lib/storefront/preview";
import { storeHomeHref } from "@/lib/storefront/home-href";
import { verifyEmailLink } from "@/lib/signed-link";
import { cleanEmail } from "@/features/marketing/email-address";
import { ConfirmSubscriptionForm } from "@/features/marketing/components/confirm-subscription-form";

export default async function ConfirmSubscriptionPage({
  searchParams,
}: {
  searchParams: Promise<{ e?: string; t?: string; s?: string }>;
}) {
  await requireStorefrontPreview({ passwordGate: false });
  const { e, t, s } = await searchParams;
  const email = cleanEmail(e);
  const requestedAt = Number(t);
  const valid = Boolean(email && s && Number.isFinite(requestedAt) && verifyEmailLink("confirm", `${email}|${requestedAt}`, s));

  return (
    <div className="space-y-4">
      <h1 className="h2">Confirm your subscription</h1>
      {valid && email && s ? (
        <ConfirmSubscriptionForm email={email} requestedAt={requestedAt} signature={s} />
      ) : (
        <p className="text-muted-foreground">This confirmation link isn&apos;t valid. Sign up again to get a new one.</p>
      )}
      <p>
        <Link href={storeHomeHref()} className="text-sm underline underline-offset-4">
          Continue shopping
        </Link>
      </p>
    </div>
  );
}
