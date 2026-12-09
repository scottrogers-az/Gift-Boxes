import Link from "next/link";
import { SignupForm } from "@/components/auth/signup-form";
import { storeHomeHref } from "@/lib/storefront/home-href";
import { getStoreName } from "@/features/settings/server/loaders";
import { resolveClaimableOrder } from "@/features/orders/server/claim-link";

export default async function SignupPage({
  searchParams,
}: {
  searchParams: Promise<{
    email?: string | string[];
    invite?: string | string[];
    order?: string | string[];
    key?: string | string[];
  }>;
}) {
  const { email, invite, order, key } = await searchParams;
  const claimable = await resolveClaimableOrder(order, key);
  const defaultEmail = claimable?.email ?? (typeof email === "string" ? email : "");
  const inviteToken = typeof invite === "string" ? invite : undefined;

  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center">
          <Link href={storeHomeHref()}>
            <h1 className="text-2xl font-bold">{await getStoreName()}</h1>
          </Link>
          <p className="mt-2 text-sm text-muted-foreground">
            {claimable
              ? `Create an account to track order ${claimable.name}.`
              : "Create an account to get started."}
          </p>
        </div>

        <SignupForm defaultEmail={defaultEmail} inviteToken={inviteToken} claim={order === undefined ? undefined : (claimable?.claim ?? null)} />
      </div>
    </div>
  );
}
