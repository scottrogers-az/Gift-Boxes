import { isSafeHref, markdownToPlainText, renderMarkdown } from "@/features/content/markdown";
import { settingBool, settingNumber, settingText } from "@/features/themes/settings";
import type { SettingValues } from "@/features/themes/types";
import type { EmailBlock, EmailDesign } from "@/features/email/types";

export interface EmailProduct {
  title: string;
  /** Store-relative path, e.g. /products/handle. */
  path: string;
  imageSrc: string | null;
  price: string;
  compareAt: string | null;
}

export interface EmailCartLine {
  title: string;
  variantTitle: string | null;
  quantity: number;
  price: string;
  imageSrc: string | null;
}

export interface RenderContext {
  appUrl: string;
  storeName: string;
  footerAddress: string;
  /** Theme logo, used when the header block has none. */
  themeLogo: string | null;
  social: { label: string; url: string }[];
  /** Resolved product lists, keyed by products-block id. */
  products: Record<string, EmailProduct[]>;
  /** Personalisation values: first_name, last_name, email, city, province, country, shop_name. */
  vars: Record<string, string>;
  unsubscribeUrl: string | null;
  /** Query params added to every link into the store (UTM + campaign marker). */
  linkParams: Record<string, string>;
  previewText: string;
  /** Abandoned checkout emails: the cart and its signed recovery link. */
  cart?: { lines: EmailCartLine[]; recoveryUrl: string } | null;
}

const FONT_STACKS: Record<string, string> = {
  sans: "Helvetica, Arial, sans-serif",
  serif: "Georgia, 'Times New Roman', serif",
  system: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
};

function esc(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const VAR_PATTERN = /\{\{\s*([a-z_]+)\s*(?:\|\s*([^}]*?)\s*)?\}\}/g;

/** `{{first_name}}` or `{{first_name | there}}`; unknown fields render empty. Plain text only. */
export function personalize(text: string, vars: Record<string, string>): string {
  return text.replace(VAR_PATTERN, (_, key: string, fallback?: string) => vars[key]?.trim() || fallback || "");
}

/**
 * Markdown with personalisation. Values are swapped in after rendering, HTML-escaped, so a
 * recipient's name can't become Markdown (a link, say) in somebody's email.
 */
function personalizedMarkdown(text: string, vars: Record<string, string>, toText = false): string {
  const values: string[] = [];
  const tokenized = text.replace(/\u0001/g, "").replace(VAR_PATTERN, (_, key: string, fallback?: string) => {
    const value = vars[key]?.trim() || fallback || "";
    values.push(toText ? value : esc(value));
    return `\u0001${values.length - 1}\u0001`;
  });
  const rendered = toText ? markdownToPlainText(tokenized) : renderMarkdown(tokenized);
  return rendered.replace(/\u0001(\d+)\u0001/g, (_, i: string) => values[Number(i)] ?? "");
}

function unescapeHtml(value: string): string {
  return value
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

/** Absolute URL for a store path or https URL; store links get the tracking params. */
export function emailHref(raw: string, ctx: Pick<RenderContext, "appUrl" | "linkParams">): string {
  const value = raw.trim();
  if (!value || !isSafeHref(value)) return ctx.appUrl;
  if (/^(mailto:|tel:|#)/i.test(value)) return value;
  let url: URL;
  try {
    url = new URL(value, `${ctx.appUrl}/`);
  } catch {
    return ctx.appUrl;
  }
  if (url.origin === new URL(ctx.appUrl).origin) {
    for (const [k, v] of Object.entries(ctx.linkParams)) if (v && !url.searchParams.has(k)) url.searchParams.set(k, v);
  }
  return url.toString();
}

function imageUrl(src: string, appUrl: string): string {
  return src.startsWith("/") ? `${appUrl}${src}` : src;
}

interface Theme {
  text: string;
  accent: string;
  button: string;
  buttonText: string;
  font: string;
}

function button(label: string, href: string, t: Theme, align = "center"): string {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" align="${align}" style="margin:0 ${align === "center" ? "auto" : "0"}"><tr><td style="border-radius:6px;background:${t.button}"><a href="${esc(href)}" style="display:inline-block;padding:12px 24px;font-family:${t.font};font-size:15px;font-weight:600;color:${t.buttonText};text-decoration:none;border-radius:6px">${esc(label)}</a></td></tr></table>`;
}

function row(inner: string, padding = "12px 32px"): string {
  return `<tr><td style="padding:${padding}">${inner}</td></tr>`;
}

function styleMarkdown(html: string, t: Theme, align: string): string {
  return html
    .replace(/<p>/g, `<p style="margin:0 0 12px;font-family:${t.font};font-size:16px;line-height:1.6;color:${t.text};text-align:${align}">`)
    .replace(/<h([1-6])>/g, `<h$1 style="margin:0 0 12px;font-family:${t.font};color:${t.text};text-align:${align}">`)
    .replace(/<a href="/g, `<a style="color:${t.accent};text-decoration:underline" href="`)
    .replace(/<blockquote>/g, `<blockquote style="margin:0 0 12px;padding-left:12px;border-left:3px solid ${t.accent}">`)
    .replace(/<hr \/>/g, `<hr style="border:none;border-top:1px solid #E5E1DA;margin:16px 0" />`);
}

function rewriteLinks(html: string, ctx: RenderContext): string {
  return html.replace(/href="([^"]*)"/g, (_, href: string) => `href="${esc(emailHref(unescapeHtml(href), ctx))}"`);
}

function renderBlock(block: EmailBlock, ctx: RenderContext, t: Theme): string {
  const s: SettingValues = block.settings;
  const text = (key: string) => personalize(settingText(s, key), ctx.vars);
  const align = settingText(s, "align") || (block.type === "text" ? "left" : "center");
  switch (block.type) {
    case "header": {
      const logo = settingText(s, "logo") || ctx.themeLogo;
      const width = settingNumber(s, "logo_width", 140);
      const inner = logo
        ? `<a href="${esc(emailHref("/", ctx))}"><img src="${esc(imageUrl(logo, ctx.appUrl))}" width="${width}" alt="${esc(ctx.storeName)}" style="display:inline-block;width:${width}px;max-width:100%;height:auto;border:0" /></a>`
        : `<a href="${esc(emailHref("/", ctx))}" style="font-family:${t.font};font-size:22px;font-weight:700;color:${t.text};text-decoration:none">${esc(ctx.storeName)}</a>`;
      return row(`<div style="text-align:${align}">${inner}</div>`, "24px 32px 12px");
    }
    case "heading": {
      const size = { large: 28, medium: 22, small: 18 }[settingText(s, "size")] ?? 28;
      return row(
        `<h1 style="margin:0;font-family:${t.font};font-size:${size}px;line-height:1.25;color:${t.text};text-align:${align}">${esc(text("text"))}</h1>`,
      );
    }
    case "text":
      return row(rewriteLinks(styleMarkdown(personalizedMarkdown(settingText(s, "text"), ctx.vars), t, align), ctx));
    case "image": {
      const src = settingText(s, "image");
      if (!src) return "";
      const full = settingBool(s, "full_width");
      const img = `<img src="${esc(imageUrl(src, ctx.appUrl))}" alt="${esc(text("alt"))}" width="${full ? 600 : 536}" style="display:block;width:100%;max-width:${full ? 600 : 536}px;height:auto;border:0" />`;
      const link = settingText(s, "link");
      return row(link ? `<a href="${esc(emailHref(link, ctx))}">${img}</a>` : img, full ? "0" : "12px 32px");
    }
    case "button":
      return row(button(text("label") || "Shop now", emailHref(settingText(s, "link") || "/", ctx), t, align), "16px 32px");
    case "products": {
      const products = ctx.products[block.id] ?? [];
      if (products.length === 0) return "";
      const columns = settingText(s, "columns") === "1" ? 1 : 2;
      const showPrice = settingBool(s, "show_price");
      const label = text("button_label");
      const cell = (p: EmailProduct) => {
        const href = esc(emailHref(p.path, ctx));
        const img = p.imageSrc
          ? `<a href="${href}"><img src="${esc(imageUrl(p.imageSrc, ctx.appUrl))}" alt="${esc(p.title)}" width="100%" style="display:block;width:100%;height:auto;border:0;border-radius:6px" /></a>`
          : "";
        const price = showPrice
          ? `<p style="margin:4px 0 0;font-family:${t.font};font-size:14px;color:${t.text}">${p.compareAt ? `<s style="opacity:.6">${esc(p.compareAt)}</s> ` : ""}${esc(p.price)}</p>`
          : "";
        const cta = label ? `<div style="margin-top:10px">${button(label, emailHref(p.path, ctx), t, "left")}</div>` : "";
        return `${img}<p style="margin:10px 0 0;font-family:${t.font};font-size:15px;font-weight:600;color:${t.text}"><a href="${href}" style="color:${t.text};text-decoration:none">${esc(p.title)}</a></p>${price}${cta}`;
      };
      const rows: string[] = [];
      for (let i = 0; i < products.length; i += columns) {
        const group = products.slice(i, i + columns);
        rows.push(
          `<tr>${group.map((p) => `<td width="${100 / columns}%" valign="top" style="padding:8px">${cell(p)}</td>`).join("")}${group.length < columns ? `<td width="${100 / columns}%"></td>` : ""}</tr>`,
        );
      }
      return row(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${rows.join("")}</table>`, "8px 24px");
    }
    case "discount": {
      const code = settingText(s, "code").trim().toUpperCase();
      if (!code) return "";
      return row(
        `<div style="border:2px dashed ${t.accent};border-radius:8px;padding:20px;text-align:center"><p style="margin:0 0 6px;font-family:${t.font};font-size:14px;color:${t.text}">${esc(text("title"))}</p><p style="margin:0 0 14px;font-family:'Courier New',monospace;font-size:24px;font-weight:700;letter-spacing:2px;color:${t.text}">${esc(code)}</p>${button(text("button_label") || "Apply at checkout", emailHref(`/discount/${encodeURIComponent(code)}`, ctx), t)}</div>`,
      );
    }
    case "divider":
      return row(`<hr style="border:none;border-top:1px solid ${settingText(s, "color") || "#E5E1DA"};margin:0" />`);
    case "spacer":
      return `<tr><td style="height:${settingNumber(s, "height", 24)}px;line-height:1px;font-size:1px">&nbsp;</td></tr>`;
    case "social": {
      if (ctx.social.length === 0) return "";
      const links = ctx.social
        .map((l) => `<a href="${esc(l.url)}" style="font-family:${t.font};font-size:13px;color:${t.accent};text-decoration:underline;margin:0 8px">${esc(l.label)}</a>`)
        .join("");
      return row(`<div style="text-align:center">${links}</div>`);
    }
    case "cart": {
      if (!ctx.cart || ctx.cart.lines.length === 0) return "";
      const lines = ctx.cart.lines
        .map(
          (l) =>
            `<tr><td width="72" valign="top" style="padding:8px 0">${l.imageSrc ? `<img src="${esc(imageUrl(l.imageSrc, ctx.appUrl))}" width="64" alt="" style="display:block;width:64px;height:auto;border:0;border-radius:6px" />` : ""}</td><td valign="top" style="padding:8px 12px;font-family:${t.font};font-size:15px;color:${t.text}"><strong>${esc(l.title)}</strong>${l.variantTitle ? `<br /><span style="font-size:13px;opacity:.7">${esc(l.variantTitle)}</span>` : ""}<br /><span style="font-size:13px;opacity:.7">Qty ${l.quantity}</span></td><td valign="top" align="right" style="padding:8px 0;font-family:${t.font};font-size:15px;color:${t.text}">${esc(l.price)}</td></tr>`,
        )
        .join("");
      return row(
        `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${lines}</table><div style="margin-top:16px">${button(text("button_label") || "Return to your cart", emailHref(ctx.cart.recoveryUrl, ctx), t)}</div>`,
      );
    }
    case "footer": {
      const note = text("note");
      const unsubscribe = ctx.unsubscribeUrl
        ? `<a href="${esc(ctx.unsubscribeUrl)}" style="color:${t.text};text-decoration:underline">Unsubscribe</a>`
        : "Unsubscribe";
      return row(
        `<div style="font-family:${t.font};font-size:12px;line-height:1.6;color:${t.text};opacity:.7;text-align:center">${note ? `<p style="margin:0 0 8px">${esc(note)}</p>` : ""}<p style="margin:0 0 8px">${esc(ctx.storeName)}${ctx.footerAddress ? ` · ${esc(ctx.footerAddress)}` : ""}</p><p style="margin:0">${unsubscribe}</p></div>`,
        "24px 32px 32px",
      );
    }
  }
}

function blockText(block: EmailBlock, ctx: RenderContext): string {
  const s = block.settings;
  const text = (key: string) => personalize(settingText(s, key), ctx.vars);
  switch (block.type) {
    case "heading":
      return text("text").toUpperCase();
    case "text":
      return personalizedMarkdown(settingText(s, "text"), ctx.vars, true);
    case "button":
      return `${text("label")}: ${emailHref(settingText(s, "link") || "/", ctx)}`;
    case "products":
      return (ctx.products[block.id] ?? []).map((p) => `${p.title} - ${p.price}\n${emailHref(p.path, ctx)}`).join("\n\n");
    case "discount": {
      const code = settingText(s, "code").trim().toUpperCase();
      return code ? `${text("title")}: ${code}\n${emailHref(`/discount/${encodeURIComponent(code)}`, ctx)}` : "";
    }
    case "image": {
      const link = settingText(s, "link");
      return link ? `${text("alt") || "Image"}: ${emailHref(link, ctx)}` : "";
    }
    case "cart":
      return ctx.cart && ctx.cart.lines.length
        ? `${ctx.cart.lines.map((l) => `${l.quantity} x ${l.title} - ${l.price}`).join("\n")}\n${text("button_label") || "Return to your cart"}: ${emailHref(ctx.cart.recoveryUrl, ctx)}`
        : "";
    case "footer":
      return [text("note"), [ctx.storeName, ctx.footerAddress].filter(Boolean).join(", "), ctx.unsubscribeUrl ? `Unsubscribe: ${ctx.unsubscribeUrl}` : ""]
        .filter(Boolean)
        .join("\n");
    default:
      return "";
  }
}

// Preview links open in a new tab, which a sandboxed iframe refuses: the preview never navigates
// away, and no clicks reach the store with the campaign's tracking params.
export function forPreview(html: string): string {
  return html.replace("<head>", '<head><base target="_blank" />');
}

export function renderEmail(design: EmailDesign, ctx: RenderContext): { html: string; text: string } {
  const d = design.settings;
  const t: Theme = {
    text: settingText(d, "text") || "#2F3031",
    accent: settingText(d, "accent") || "#B5654A",
    button: settingText(d, "button") || "#2F3031",
    buttonText: settingText(d, "button_text") || "#FFFFFF",
    font: FONT_STACKS[settingText(d, "font")] ?? FONT_STACKS.sans,
  };
  const background = settingText(d, "background") || "#F4F2EE";
  const content = settingText(d, "content_background") || "#FFFFFF";
  const preheader = ctx.previewText
    ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all">${esc(personalize(ctx.previewText, ctx.vars))}${"&nbsp;&zwnj;".repeat(40)}</div>`
    : "";
  const body = design.blocks.map((b) => renderBlock(b, ctx, t)).join("");
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width,initial-scale=1" /><meta name="color-scheme" content="light" /><meta name="supported-color-schemes" content="light" /><title>${esc(ctx.storeName)}</title></head><body style="margin:0;padding:0;background:${background}">${preheader}<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${background}"><tr><td align="center" style="padding:24px 12px"><table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background:${content};border-radius:8px">${body}</table></td></tr></table></body></html>`;
  const text = design.blocks
    .map((b) => blockText(b, ctx))
    .filter(Boolean)
    .join("\n\n");
  return { html, text };
}
