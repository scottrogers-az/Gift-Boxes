const ALLOWED_TAGS = new Set([
  "p", "br", "strong", "b", "em", "i", "u", "s", "ul", "ol", "li",
  "a", "h2", "h3", "h4", "blockquote", "span", "div",
]);
const VOID_TAGS = new Set(["br"]);
// Content inside these is dropped entirely, not just the tags.
const DROP_CONTENT_TAGS = new Set([
  "script", "style", "iframe", "object", "embed", "noscript", "template",
  "svg", "math", "textarea", "select", "title", "head",
]);

function escapeText(text: string): string {
  return text.replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function safeHref(attrs: string): string | null {
  const match = attrs.match(/(?:^|\s)href\s*=\s*("([^"]*)"|'([^']*)'|([^\s"'>]+))/i);
  if (!match) return null;
  const href = (match[2] ?? match[3] ?? match[4] ?? "").trim();
  const normalized = href.replace(/[\u0000-\u001f\s]/g, "").toLowerCase();
  // "//host", "/\host" and an entity-encoded second slash all resolve off-site.
  if (/^(https?:|mailto:|tel:|\/|#)/.test(normalized) && !/^\/[/\\&]/.test(normalized)) {
    return href.replace(/"/g, "&quot;");
  }
  return null;
}

/**
 * Allowlist sanitizer for product/collection descriptions. Descriptions come from staff
 * and from imported CSV files, and the storefront renders them as HTML.
 */
export function sanitizeHtml(input: string): string {
  if (!input) return "";
  const out: string[] = [];
  const tokens = input.split(/(<[^>]*>)/g);
  let dropDepth = 0;
  let dropTag = "";

  for (const token of tokens) {
    if (!token) continue;
    const tag = token.match(/^<\s*(\/)?\s*([a-zA-Z][a-zA-Z0-9]*)([^>]*)>$/);

    if (!token.startsWith("<") || !token.endsWith(">")) {
      if (dropDepth === 0) out.push(escapeText(token));
      continue;
    }
    if (!tag) continue;

    const closing = Boolean(tag[1]);
    const name = tag[2].toLowerCase();
    const attrs = tag[3] ?? "";

    if (dropDepth > 0) {
      if (name === dropTag) dropDepth += closing ? -1 : attrs.trim().endsWith("/") ? 0 : 1;
      continue;
    }
    if (DROP_CONTENT_TAGS.has(name)) {
      if (!closing && !attrs.trim().endsWith("/")) {
        dropDepth = 1;
        dropTag = name;
      }
      continue;
    }
    if (!ALLOWED_TAGS.has(name)) continue;

    if (closing) {
      if (!VOID_TAGS.has(name)) out.push(`</${name}>`);
    } else if (name === "a") {
      const href = safeHref(attrs);
      out.push(href ? `<a href="${href}" rel="noopener noreferrer">` : "<a>");
    } else {
      out.push(`<${name}>`);
    }
  }
  return out.join("").trim();
}

export function stripHtml(input: string): string {
  return input
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}
