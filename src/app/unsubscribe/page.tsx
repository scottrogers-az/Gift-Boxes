import Link from "next/link";
import { requireStorefrontPreview } from "@/lib/storefront/preview";
import { storeHomeHref } from "@/lib/storefront/home-href";
import { verifyEmailLink } from "@/lib/signed-link";
import { cleanEmail } from "@/features/marketing/email-address";
import { UnsubscribeForm } from "@/features/marketing/components/unsubscribe-form";

export default async function UnsubscribePage({
  searchParams,
}: {
  searchParams: Promise<{ e?: string; s?: string; c?: string }>;
}) {
  await requireStorefrontPreview({ passwordGate: false });
  const { e, s, c } = await searchParams;
  const email = cleanEmail(e);
  const valid = Boolean(email && s && verifyEmailLink("unsubscribe", email, s));

  return (
    <div className="space-y-4">
      <h1 className="h2">Email preferences</h1>
      {valid && email && s ? (
        <UnsubscribeForm email={email} signature={s} campaignId={c ?? null} />
      ) : (
        <p className="text-muted-foreground">
          This unsubscribe link isn&apos;t valid. Use the link at the bottom of your latest email from us.
        </p>
      )}
      <p>
        <Link href={storeHomeHref()} className="text-sm underline underline-offset-4">
          Back to the store
        </Link>
      </p>
    </div>
  );
}
