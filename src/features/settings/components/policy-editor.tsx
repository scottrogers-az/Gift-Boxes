"use client";

import { ExternalLink } from "lucide-react";
import { AdminCard } from "@/components/admin/admin-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { savePolicy } from "@/features/settings/server/actions";
import { POLICY_TEMPLATES } from "@/features/settings/policy-templates";
import { MarkdownEditor } from "@/features/content/components/markdown-editor";
import type { PolicyHandle } from "@/features/content/types";
import { Field, FormMessage, useSettingsForm } from "./form-kit";

export function PolicyEditor({
  handle,
  initial,
  previewVars,
}: {
  handle: PolicyHandle;
  initial: { title: string; body: string };
  previewVars: Record<string, string>;
}) {
  const form = useSettingsForm(initial, (value) => savePolicy(handle, value));
  const { value, update } = form;

  return (
    <>
      {form.saveBar}
      <FormMessage error={form.error} notice={form.notice} />
      <AdminCard
        actions={
          <Button
            variant="outline"
            size="sm"
            render={<a href={`/policies/${handle}`} target="_blank" rel="noreferrer" />}
          >
            <ExternalLink /> View
          </Button>
        }
        title="Policy"
        description="Use {{store.name}}, {{store.email}}, {{store.phone}} and {{store.address}} to insert your store details."
      >
        <div className="space-y-4">
          <Field label="Title">
            {(id) => <Input id={id} value={value.title} onChange={(e) => update({ title: e.target.value })} />}
          </Field>
          <Field label="Content">
            {(id) => (
              <MarkdownEditor
                id={id}
                value={value.body}
                onChange={(body) => update({ body })}
                previewVars={previewVars}
                placeholder="Leave empty to hide this policy from your store."
              />
            )}
          </Field>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              if (value.body.trim() && !confirm("Replace the current content with the template?")) return;
              update({ body: POLICY_TEMPLATES[handle] });
            }}
          >
            Create from template
          </Button>
          <p className="text-xs text-muted-foreground">
            Templates are generic starting points, not legal advice. Review them for your business and location.
          </p>
        </div>
      </AdminCard>
    </>
  );
}
