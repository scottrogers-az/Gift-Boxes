import { notFound } from "next/navigation";
import { AdminPage } from "@/components/admin/admin-page";
import { requirePermission } from "@/features/staff/server/access";
import { getPolicies, getStoreSettings } from "@/features/settings/server/loaders";
import { storeTemplateVars } from "@/features/settings/template-vars";
import { PolicyEditor } from "@/features/settings/components/policy-editor";
import { POLICY_HANDLES, type PolicyHandle } from "@/features/content/types";

export default async function PolicyPage({ params }: { params: Promise<{ handle: string }> }) {
  await requirePermission("settings");
  const { handle } = await params;
  if (!(POLICY_HANDLES as readonly string[]).includes(handle)) notFound();
  const [policies, store] = await Promise.all([getPolicies(), getStoreSettings()]);
  const policy = policies[handle as PolicyHandle];

  return (
    <AdminPage title={policy.title} backHref="/admin/settings/policies" backLabel="Policies" width="narrow">
      <PolicyEditor
        handle={policy.handle}
        initial={{ title: policy.title, body: policy.body }}
        previewVars={storeTemplateVars(store)}
      />
    </AdminPage>
  );
}
