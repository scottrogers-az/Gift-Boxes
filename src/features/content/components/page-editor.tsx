"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AdminCard } from "@/components/admin/admin-card";
import { AdminLayoutColumns } from "@/components/admin/admin-page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field, FormMessage, RadioGroup, useSettingsForm } from "@/features/settings/components/form-kit";
import { MarkdownEditor } from "@/features/content/components/markdown-editor";
import { deletePage, savePage, type PageInput } from "@/features/content/server/page-actions";
import { toHandle } from "@/features/content/handles";

export function PageEditor({ id, initial }: { id: string | null; initial: PageInput }) {
  const router = useRouter();
  const [handleTouched, setHandleTouched] = useState(Boolean(id));
  const [deleting, startDelete] = useTransition();
  const [deleteError, setDeleteError] = useState("");

  const form = useSettingsForm(initial, async (value) => {
    const result = await savePage(id, value);
    if (result.ok && !id) router.replace(`/admin/content/pages/${result.id}`);
    return result;
  });
  const { value, update } = form;

  function remove() {
    if (!id || !confirm(`Delete “${value.title}”? This can't be undone.`)) return;
    startDelete(async () => {
      const result = await deletePage(id);
      if (!result.ok) return setDeleteError(result.error);
      router.push("/admin/content");
      router.refresh();
    });
  }

  return (
    <>
      {form.saveBar}
      <FormMessage error={form.error || deleteError} notice={form.notice} />
      <AdminLayoutColumns
        main={
          <>
            <AdminCard>
              <div className="space-y-4">
                <Field label="Title">
                  {(fieldId) => (
                    <Input
                      id={fieldId}
                      value={value.title}
                      placeholder="e.g. Contact us, Sizing chart, FAQs"
                      onChange={(e) =>
                        update({ title: e.target.value, ...(handleTouched ? {} : { handle: toHandle(e.target.value) }) })
                      }
                    />
                  )}
                </Field>
                <Field label="Content">
                  {(fieldId) => <MarkdownEditor id={fieldId} value={value.body} onChange={(body) => update({ body })} />}
                </Field>
              </div>
            </AdminCard>
            <AdminCard title="Search engine listing" description="Add a title and description to see how this page might appear in search results.">
              <div className="space-y-4">
                <Field label="Page title">
                  {(fieldId) => (
                    <Input
                      id={fieldId}
                      value={value.seo.title}
                      placeholder={value.title}
                      onChange={(e) => update({ seo: { ...value.seo, title: e.target.value } })}
                    />
                  )}
                </Field>
                <Field label="Meta description">
                  {(fieldId) => (
                    <Textarea
                      id={fieldId}
                      value={value.seo.description}
                      onChange={(e) => update({ seo: { ...value.seo, description: e.target.value } })}
                    />
                  )}
                </Field>
                <Field label="URL handle" hint={`/pages/${toHandle(value.handle || value.title) || "…"}`}>
                  {(fieldId) => (
                    <Input
                      id={fieldId}
                      value={value.handle}
                      onChange={(e) => {
                        setHandleTouched(true);
                        update({ handle: e.target.value });
                      }}
                    />
                  )}
                </Field>
              </div>
            </AdminCard>
          </>
        }
        aside={
          <>
            <AdminCard title="Visibility">
              <RadioGroup
                name="visibility"
                value={value.published ? "visible" : "hidden"}
                onChange={(v) => update({ published: v === "visible" })}
                options={[
                  { value: "visible", label: "Visible" },
                  { value: "hidden", label: "Hidden" },
                ]}
              />
            </AdminCard>
            {id && (
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  render={<a href={`/pages/${initial.handle}`} target="_blank" rel="noreferrer" />}
                >
                  View page
                </Button>
                <Button variant="destructive" size="sm" onClick={remove} disabled={deleting}>
                  Delete page
                </Button>
              </div>
            )}
          </>
        }
      />
    </>
  );
}
