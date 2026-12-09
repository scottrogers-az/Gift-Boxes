import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isSellerDeployment } from "@/config/landing";
import { requireStorefrontPreview } from "@/lib/storefront/preview";
import { getPolicies, getStoreSettings } from "@/features/settings/server/loaders";
import { storeTemplateVars } from "@/features/settings/template-vars";
import { interpolate, renderMarkdown } from "@/features/content/markdown";
import { POLICY_HANDLES, type Policy } from "@/features/content/types";
import { StorefrontArticle } from "@/features/content/components/storefront-article";
import type { SearchParams } from "@/features/themes/section-contract";

type Params = { params: Promise<{ handle: string }> };
type Props = Params & { searchParams: Promise<SearchParams> };

async function findPolicy(handle: string): Promise<Policy | null> {
  if (!(POLICY_HANDLES as readonly string[]).includes(handle)) return null;
  const policy = (await getPolicies())[handle as Policy["handle"]];
  return policy.body.trim() ? policy : null;
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const policy = await findPolicy((await params).handle);
  if (!policy) return {};
  return {
    title: policy.title,
    ...(isSellerDeployment() ? { robots: { index: false, follow: false } } : {}),
  };
}

export default async function PolicyPage({ params, searchParams }: Props) {
  await requireStorefrontPreview();
  const policy = await findPolicy((await params).handle);
  if (!policy) notFound();
  const vars = storeTemplateVars(await getStoreSettings());
  return (
    <StorefrontArticle
      title={policy.title}
      html={renderMarkdown(interpolate(policy.body, vars))}
      searchParams={await searchParams}
    />
  );
}
