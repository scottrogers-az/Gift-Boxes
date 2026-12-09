import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { requirePermission } from "@/features/staff/server/access";
import { listCollections, listProducts } from "@/features/products/server/storefront";
import { isStorageConfigured } from "@/lib/storage/server";
import { getCampaign } from "@/features/email/server/repo";
import { CampaignEditor } from "@/features/email/components/campaign-editor";

export const metadata: Metadata = { title: "Edit email", robots: { index: false, follow: false } };

export default async function CampaignEditPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("marketing");
  const { id } = await params;
  const campaign = await getCampaign(id);
  if (!campaign) notFound();
  if (campaign.status !== "draft") redirect(`/admin/marketing/campaigns/${id}`);

  const [collections, { products }, storageReady] = await Promise.all([
    listCollections(),
    listProducts(),
    isStorageConfigured(),
  ]);
  const links = [
    { label: "Home page", url: "/" },
    { label: "All products", url: "/collections/all" },
    ...collections.map((c) => ({ label: `Collection: ${c.title}`, url: `/collections/${c.handle}` })),
    ...products.map((p) => ({ label: `Product: ${p.title}`, url: `/products/${p.handle}` })),
  ];

  return (
    <CampaignEditor
      campaign={campaign}
      backHref={campaign.automation ? "/admin/marketing/automations" : `/admin/marketing/campaigns/${campaign.id}`}
      storageReady={storageReady}
      resources={{
        collections: collections.map((c) => ({ handle: c.handle, title: c.title })),
        products: products.map((p) => ({ handle: p.handle, title: p.title })),
        menus: [],
        links,
      }}
    />
  );
}
