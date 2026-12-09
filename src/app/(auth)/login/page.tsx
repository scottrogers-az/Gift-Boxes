import Link from "next/link";
import { LoginForm } from "@/components/auth/login-form";
import { storeHomeHref } from "@/lib/storefront/home-href";
import { getStoreName } from "@/features/settings/server/loaders";
import { resolveClaimableOrder } from "@/features/orders/server/claim-link";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ order?: string | string[]; key?: string | string[] }>;
}) {
  const { order, key } = await searchParams;
  const claimable = await resolveClaimableOrder(order, key);

  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center">
          <Link href={storeHomeHref()}>
            <h1 className="text-2xl font-bold">{await getStoreName()}</h1>
          </Link>
          <p className="mt-2 text-sm text-muted-foreground">
            {claimable
              ? `Sign in to add order ${claimable.name} to your account.`
              : "Welcome back! Sign in to your account."}
          </p>
        </div>

        <LoginForm defaultEmail={claimable?.email} claim={order === undefined ? undefined : (claimable?.claim ?? null)} />
      </div>
    </div>
  );
}
