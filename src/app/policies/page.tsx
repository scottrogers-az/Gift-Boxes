import type { Metadata } from "next";
import Link from "next/link";
import { StorefrontShell } from "@/components/storefront/storefront-shell";
import { requireStorefrontPreview } from "@/lib/storefront/preview";
import { getPolicies } from "@/features/settings/server/loaders";
import { POLICY_HANDLES } from "@/features/content/types";
import { storefrontContext } from "@/features/themes/render";

export const metadata: Metadata = { title: "Policies" };

export default async function PoliciesIndexPage() {
  await requireStorefrontPreview();
  const [policies, context] = await Promise.all([getPolicies(), storefrontContext("page")]);
  const visible = POLICY_HANDLES.map((h) => policies[h]).filter((p) => p.body.trim());

  return (
    <StorefrontShell context={context}>
      <div className="page-width py-16 md:py-24">
        <div className="mx-auto max-w-3xl">
          <h1 className="h-display">Policies</h1>
          <ul className="mt-10 divide-y divide-border border-y border-border">
            {visible.map((p) => (
              <li key={p.handle}>
                <Link href={`/policies/${p.handle}`} className="block py-5 text-lg hover:underline">
                  {p.title}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </StorefrontShell>
  );
}
