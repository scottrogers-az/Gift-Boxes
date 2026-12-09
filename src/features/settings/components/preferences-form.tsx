"use client";

import { useRef, useState, useTransition } from "react";
import { Upload } from "lucide-react";
import { AdminCard } from "@/components/admin/admin-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { savePreferences } from "@/features/settings/server/actions";
import { uploadImage } from "@/lib/storage/client";
import { ACCEPTED_IMAGE_TYPES, STORAGE_SETUP_HELP } from "@/lib/storage/config";
import { Field, FormMessage, ToggleRow, useSettingsForm } from "./form-kit";

export interface PreferencesFormValue {
  title: string;
  metaDescription: string;
  socialImage: { src: string; alt: string } | null;
  passwordEnabled: boolean;
  password: string;
  passwordMessage: string;
}

export function PreferencesForm({
  initial,
  storageReady,
  storeName,
}: {
  initial: PreferencesFormValue;
  storageReady: boolean;
  storeName: string;
}) {
  const form = useSettingsForm(initial, savePreferences);
  const { value, update } = form;
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, startUpload] = useTransition();
  const [uploadError, setUploadError] = useState("");
  const [imageUrl, setImageUrl] = useState("");

  function upload(file: File | undefined) {
    if (!file) return;
    setUploadError("");
    startUpload(async () => {
      try {
        const uploaded = await uploadImage("theme", "social", file);
        update({ socialImage: { src: uploaded.src, alt: value.socialImage?.alt || storeName } });
      } catch (err) {
        setUploadError(err instanceof Error ? err.message : "Upload failed.");
      }
      if (fileRef.current) fileRef.current.value = "";
    });
  }

  return (
    <>
      {form.saveBar}
      <FormMessage error={form.error || uploadError} notice={form.notice} />

      <AdminCard title="Home page title and meta description" description="The title and meta description help define how your store shows up on search engines.">
        <div className="space-y-4">
          <Field label="Home page title" hint={`${value.title.length} of 70 characters used`}>
            {(id) => <Input id={id} value={value.title} maxLength={120} onChange={(e) => update({ title: e.target.value })} />}
          </Field>
          <Field label="Meta description" hint={`${value.metaDescription.length} of 160 characters used`}>
            {(id) => (
              <Textarea id={id} value={value.metaDescription} maxLength={320} onChange={(e) => update({ metaDescription: e.target.value })} />
            )}
          </Field>
        </div>
      </AdminCard>

      <AdminCard title="Social sharing image" description="Shown when your store is shared on social media and messaging apps. 1200 × 630 px works best.">
        <div className="space-y-3">
          {value.socialImage ? (
            // eslint-disable-next-line @next/next/no-img-element -- arbitrary hosts; next/image needs configured remotes
            <img src={value.socialImage.src} alt={value.socialImage.alt} className="aspect-[1200/630] w-full max-w-md rounded-lg border object-cover" />
          ) : (
            <p className="text-sm text-muted-foreground">No image. Links to your store will show without a preview image.</p>
          )}
          {!storageReady && <p className="text-xs text-muted-foreground">{STORAGE_SETUP_HELP}</p>}
          <div className="flex flex-wrap gap-2">
            <input ref={fileRef} type="file" accept={ACCEPTED_IMAGE_TYPES.join(",")} className="hidden" onChange={(e) => upload(e.target.files?.[0])} />
            <Button type="button" variant="outline" size="sm" disabled={!storageReady || uploading} onClick={() => fileRef.current?.click()}>
              <Upload /> {uploading ? "Uploading…" : "Upload image"}
            </Button>
            {value.socialImage && (
              <Button type="button" variant="ghost" size="sm" onClick={() => update({ socialImage: null })}>
                Remove
              </Button>
            )}
          </div>
          <div className="flex gap-2">
            <Input value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} placeholder="Or use an image URL (https://…)" />
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!/^https:\/\/\S+$/i.test(imageUrl.trim())}
              onClick={() => {
                update({ socialImage: { src: imageUrl.trim(), alt: value.socialImage?.alt || storeName } });
                setImageUrl("");
              }}
            >
              Use URL
            </Button>
          </div>
          {value.socialImage && (
            <Field label="Image description (alt text)">
              {(id) => (
                <Input
                  id={id}
                  value={value.socialImage?.alt ?? ""}
                  onChange={(e) => value.socialImage && update({ socialImage: { ...value.socialImage, alt: e.target.value } })}
                />
              )}
            </Field>
          )}
        </div>
      </AdminCard>

      <AdminCard title="Password protection" description="Restrict access to visitors with the password. Staff signed in to the admin can always see the store.">
        <div className="space-y-4">
          <ToggleRow
            label="Restrict access to visitors with the password"
            checked={value.passwordEnabled}
            onChange={(passwordEnabled) => update({ passwordEnabled })}
          />
          <Field label="Password" hint="Share this with people you want to preview the store.">
            {(id) => (
              <Input id={id} value={value.password} autoComplete="off" maxLength={100} onChange={(e) => update({ password: e.target.value })} />
            )}
          </Field>
          <Field label="Message for your visitors">
            {(id) => (
              <Textarea id={id} value={value.passwordMessage} maxLength={1000} onChange={(e) => update({ passwordMessage: e.target.value })} />
            )}
          </Field>
        </div>
      </AdminCard>
    </>
  );
}
