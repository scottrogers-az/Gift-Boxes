import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { NewsletterForm } from "@/components/storefront/newsletter-form";
import { SCHEME_SETTING, paddingSettings, SectionShell } from "@/components/storefront/section-shell";
import { getMenu } from "@/features/navigation/server/menus";
import { menuItemHref } from "@/features/navigation/links";
import { getPolicies } from "@/features/settings/server/loaders";
import { POLICY_HANDLES } from "@/features/content/types";
import { renderMarkdown } from "@/features/content/markdown";
import { SOCIAL_KEYS } from "@/features/themes/theme-settings";
import { settingBool, settingText } from "@/features/themes/settings";
import { themeHref } from "@/features/themes/links";
import type { SectionProps } from "@/features/themes/section-contract";
import type { SectionSchema } from "@/features/themes/types";

export const schema: SectionSchema = {
  type: "footer",
  name: "Footer",
  groups: ["footer"],
  main: true,
  settings: [
    { ...SCHEME_SETTING, default: "scheme-2" },
    { type: "checkbox", id: "show_social", label: "Show social links", info: "Set links in Theme settings → Social media.", default: true },
    { type: "checkbox", id: "show_payment_icons", label: "Show payment icons", default: true },
    { type: "checkbox", id: "show_policies", label: "Show policy links", default: true },
    ...paddingSettings(72, 32),
  ],
  blocks: [
    {
      type: "newsletter",
      name: "Email signup",
      limit: 1,
      settings: [
        { type: "text", id: "heading", label: "Heading", default: "Join our list" },
        { type: "textarea", id: "text", label: "Text", default: "New colours, restocks and the occasional good deal." },
      ],
    },
    {
      type: "menu",
      name: "Menu",
      settings: [
        { type: "text", id: "heading", label: "Heading", default: "Shop" },
        { type: "menu", id: "menu", label: "Menu", default: "footer" },
      ],
    },
    {
      type: "text",
      name: "Text",
      settings: [
        { type: "text", id: "heading", label: "Heading", default: "About" },
        { type: "richtext", id: "text", label: "Text", default: "Share something about your store." },
      ],
    },
  ],
  maxBlocks: 5,
  presets: [{ name: "Footer", blocks: [{ type: "newsletter" }, { type: "menu" }] }],
};

const PAYMENT_METHODS = ["Visa", "Mastercard", "Amex", "Apple Pay", "Google Pay"];

async function FooterMenu({ heading, handle }: { heading: string; handle: string }) {
  const menu = await getMenu(handle);
  if (!menu || menu.items.length === 0) return null;
  return (
    <nav aria-label={heading || menu.title}>
      {heading && <h2 className="eyebrow mb-5">{heading}</h2>}
      <ul className="space-y-3 text-[0.95rem]">
        {menu.items.map((item) => (
          <li key={item.id}>
            <Link href={menuItemHref(item)} className="underline-offset-4 hover:underline">
              {item.title}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export async function Component({ section, context }: SectionProps) {
  const s = section.settings;
  const theme = context.theme.settings;
  const blocks = section.blocks.filter((b) => !b.disabled);
  const socials = SOCIAL_KEYS.map(([key, label]) => ({ label, href: themeHref(theme[key]) })).filter((l) => l.href);
  const policies = settingBool(s, "show_policies") ? await getPolicies() : null;
  const policyLinks = policies ? POLICY_HANDLES.map((h) => policies[h]).filter((p) => p.body.trim()) : [];

  return (
    <SectionShell settings={s} as="footer" className="border-t border-border">
      <div className="grid gap-12 md:grid-cols-12">
        {blocks.map((block) => {
          const b = block.settings;
          if (block.type === "newsletter") {
            return (
              <div key={block.id} className="md:col-span-5 md:pr-12">
                <h2 className="h3">{settingText(b, "heading")}</h2>
                {settingText(b, "text") && <p className="mt-3 max-w-sm text-muted-foreground">{settingText(b, "text")}</p>}
                <NewsletterForm source="footer" className="mt-6 max-w-md" />
              </div>
            );
          }
          if (block.type === "menu") {
            return (
              <div key={block.id} className="md:col-span-2">
                <FooterMenu heading={settingText(b, "heading")} handle={settingText(b, "menu") || "footer"} />
              </div>
            );
          }
          return (
            <div key={block.id} className="md:col-span-3">
              {settingText(b, "heading") && <h2 className="eyebrow mb-5">{settingText(b, "heading")}</h2>}
              <div className="rte text-[0.95rem] text-muted-foreground" dangerouslySetInnerHTML={{ __html: renderMarkdown(settingText(b, "text")) }} />
            </div>
          );
        })}
      </div>

      {settingBool(s, "show_social") && socials.length > 0 && (
        <ul className="mt-14 flex flex-wrap gap-2" aria-label="Social media">
          {socials.map((social) => (
            <li key={social.label}>
              <a
                href={social.href}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-full border border-border px-4 py-2 text-sm transition-colors hover:border-foreground"
              >
                {social.label}
                <ArrowUpRight className="size-3.5" />
              </a>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-14 flex flex-col gap-6 border-t border-border pt-8 text-xs text-muted-foreground md:flex-row md:items-center md:justify-between">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <span>
            &copy; {new Date().getFullYear()} {context.storeName}
          </span>
          {policyLinks.map((p) => (
            <Link key={p.handle} href={`/policies/${p.handle}`} className="hover:text-foreground">
              {p.title}
            </Link>
          ))}
        </div>
        {settingBool(s, "show_payment_icons") && (
          <ul className="flex flex-wrap gap-1.5" aria-label="Payment methods">
            {PAYMENT_METHODS.map((m) => (
              <li key={m} className="rounded-[5px] border border-border bg-background px-2 py-1 text-[10px] font-medium tracking-wide text-foreground/80">
                {m}
              </li>
            ))}
          </ul>
        )}
      </div>
    </SectionShell>
  );
}
