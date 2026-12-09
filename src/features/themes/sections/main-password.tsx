import Image from "next/image";
import { imageProps } from "@/lib/images";
import Link from "next/link";
import { NewsletterForm } from "@/components/storefront/newsletter-form";
import { SCHEME_SETTING } from "@/components/storefront/section-shell";
import { schemeClass } from "@/features/themes/css";
import { getOnlineStorePreferences } from "@/features/settings/server/loaders";
import { unlockStorefront } from "@/features/settings/server/password-actions";
import { settingBool, settingText } from "@/features/themes/settings";
import { searchParam, type SectionProps } from "@/features/themes/section-contract";
import type { SectionSchema } from "@/features/themes/types";

export const schema: SectionSchema = {
  type: "main-password",
  name: "Password page",
  templates: ["password"],
  main: true,
  settings: [
    { type: "image", id: "image", label: "Background image" },
    { type: "checkbox", id: "show_newsletter", label: "Show email signup", default: true },
    { ...SCHEME_SETTING, default: "scheme-2" },
  ],
  presets: [{ name: "Password page" }],
};

export async function Component({ section, context }: SectionProps) {
  const s = section.settings;
  const prefs = await getOnlineStorePreferences();
  const error = searchParam(context.searchParams, "error");
  const image = settingText(s, "image");
  const logo = settingText(context.theme.settings, "logo");

  return (
    <div className={`${schemeClass(s.color_scheme)} relative flex min-h-[100svh] flex-col`}>
      {image && (
        <>
          <Image {...imageProps(image)} alt="" fill priority sizes="100vw" className="object-cover" />
          <div className="absolute inset-0 bg-[var(--background)]/80" aria-hidden />
        </>
      )}
      <main className="relative flex flex-1 items-center justify-center px-4 py-16">
        <div className="w-full max-w-md text-center">
          {logo ? (
            <Image {...imageProps(logo)} alt={context.storeName} width={260} height={80} className="mx-auto h-auto w-[var(--logo-width)]" />
          ) : (
            <p className="font-heading text-4xl">{context.storeName}</p>
          )}
          {prefs.passwordMessage && <p className="h3 mt-8 whitespace-pre-line">{prefs.passwordMessage}</p>}
          {settingBool(s, "show_newsletter") && <NewsletterForm source="password-page" buttonLabel="Notify me" className="mt-8" />}

          <form action={unlockStorefront} className="mt-12 border-t border-border pt-8 text-left">
            <label htmlFor="storefront-password" className="text-sm font-medium">
              Enter store using password
            </label>
            <div className="mt-2 flex gap-2">
              <input
                id="storefront-password"
                name="password"
                type="password"
                required
                autoComplete="current-password"
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? "storefront-password-error" : undefined}
                className="h-11 min-w-0 flex-1 rounded-[var(--button-radius)] border border-input bg-background px-4 outline-none focus-visible:border-foreground"
              />
              <button type="submit" className="btn btn-primary h-11 px-5">
                Enter
              </button>
            </div>
            {error && (
              <p id="storefront-password-error" role="alert" className="mt-2 text-sm text-destructive">
                Incorrect password. Try again.
              </p>
            )}
          </form>
          <p className="mt-10 text-xs text-muted-foreground">
            Are you the store owner?{" "}
            <Link href="/login?redirect=/admin" className="underline underline-offset-2">
              Log in here
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
