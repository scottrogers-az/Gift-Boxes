import { themeStylesheet } from "@/features/themes/css";
import { renderSectionGroup, renderTemplate } from "@/features/themes/render";
import { settingBool, settingText } from "@/features/themes/settings";
import type { StorefrontContext } from "@/features/themes/section-contract";
import { ThemeOptionsProvider, type StorefrontThemeOptions } from "./theme-context";
import { ThemePreviewBridge } from "./theme-preview-bridge";

function themeOptions(context: StorefrontContext): StorefrontThemeOptions {
  const s = context.theme.settings;
  return {
    cardStyle: settingText(s, "card_style") === "card" ? "card" : "standard",
    cardRatio: settingText(s, "card_image_ratio") === "square" ? "square" : "portrait",
    cardHoverImage: settingBool(s, "card_hover_image"),
    cardSwatches: settingBool(s, "card_swatches"),
    cardQuickAdd: settingBool(s, "card_quick_add"),
    cartType: settingText(s, "cart_type") === "page" ? "page" : "drawer",
  };
}

/**
 * Storefront root: theme settings as CSS variables, the header and footer section groups
 * around the page, and the editor bridge when rendering a draft preview.
 */
export function StorefrontShell({
  context,
  chrome = true,
  children,
}: {
  context: StorefrontContext;
  chrome?: boolean;
  children: React.ReactNode;
}) {
  const options = themeOptions(context);
  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: themeStylesheet(context.theme.settings) }} />
      <div
        data-meridian=""
        data-card-style={options.cardStyle}
        data-card-ratio={options.cardRatio}
        className="meridian scheme-1 flex min-h-screen flex-col"
      >
        <ThemeOptionsProvider value={options}>
          <a href="#main-content" className="skip-link">
            Skip to content
          </a>
          {chrome && renderSectionGroup("header", context)}
          <main id="main-content" className="flex-1">
            {children}
          </main>
          {chrome && renderSectionGroup("footer", context)}
        </ThemeOptionsProvider>
        {context.preview && <ThemePreviewBridge />}
      </div>
    </>
  );
}

/** A full storefront page for one JSON template. */
export function TemplatePage({ context, chrome = true }: { context: StorefrontContext; chrome?: boolean }) {
  return (
    <StorefrontShell context={context} chrome={chrome}>
      {renderTemplate(context.template, context)}
    </StorefrontShell>
  );
}
