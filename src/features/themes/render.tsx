import "server-only";

import { getStoreName } from "@/features/settings/server/loaders";
import { SECTION_REGISTRY } from "./sections";
import { getStorefrontTheme } from "./server/theme";
import { searchParam, type SearchParams, type StorefrontContext } from "./section-contract";
import type { ThemeTemplate, ThemeTemplateName } from "./types";

function renderSections(template: ThemeTemplate, context: StorefrontContext) {
  return template.sections
    .filter((section) => !section.disabled)
    .map((section) => {
      const mod = SECTION_REGISTRY[section.type];
      if (!mod) return null;
      const { Component, schema } = mod;
      // `contents` keeps sticky headers working; the editor finds sections by this id.
      return (
        <div key={section.id} className="contents" data-section-id={section.id} data-section-type={section.type}>
          <Component section={section} context={context} />
          {context.preview && (
            // Shown by CSS only when the section rendered nothing, so it can still be found and selected.
            <div data-section-placeholder="" className="page-width py-6">
              <p className="rounded-[var(--card-radius,0.75rem)] border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
                <strong className="text-foreground">{schema.name}</strong> has nothing to show here yet. It appears on your
                store once there&apos;s content for it.
              </p>
            </div>
          )}
        </div>
      );
    });
}

/** Composes a JSON template's sections server-side, in their saved order. */
export function renderTemplate(templateName: ThemeTemplateName, context: StorefrontContext) {
  return renderSections(context.theme.templates[templateName], context);
}

export function renderSectionGroup(group: "header" | "footer", context: StorefrontContext) {
  return renderSections(context.theme.groups[group], context);
}

export async function storefrontContext(
  template: ThemeTemplateName,
  searchParams: SearchParams = {},
  extra: Partial<Pick<StorefrontContext, "product" | "collection" | "page">> = {},
): Promise<StorefrontContext> {
  const [{ theme, preview }, storeName] = await Promise.all([
    getStorefrontTheme(searchParam(searchParams, "themePreview") === "draft"),
    getStoreName(),
  ]);
  return { template, theme, preview, storeName, searchParams, ...extra };
}
