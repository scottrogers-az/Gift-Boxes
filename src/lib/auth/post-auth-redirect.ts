// Resolve against our origin so "//evil.com", "/\evil.com" and tab/newline tricks can't leave the site.
function safeRedirectParam(): string | null {
  if (typeof window === "undefined") return null;
  const target = new URLSearchParams(window.location.search).get("redirect");
  if (!target || !target.startsWith("/")) return null;
  try {
    const url = new URL(target, window.location.origin);
    if (url.origin !== window.location.origin) return null;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return null;
  }
}

export function postAuthRedirect(isStaff: boolean): string {
  return safeRedirectParam() ?? (isStaff ? "/admin" : "/account");
}
