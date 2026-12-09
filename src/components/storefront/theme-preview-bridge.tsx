"use client";

import { useEffect } from "react";

const SCROLL_KEY = "theme-preview-scroll";

/**
 * Runs only inside the theme editor's preview iframe. Store links are handed to the
 * editor (which reloads the iframe with the draft flag) instead of navigating away from
 * the draft, the scroll position survives the editor's reloads, and the editor can ask
 * for a section to be scrolled into view.
 */
export function ThemePreviewBridge() {
  useEffect(() => {
    if (window.parent === window) return;
    const origin = window.location.origin;
    const post = (message: object) => window.parent.postMessage(message, origin);

    try {
      const saved = sessionStorage.getItem(SCROLL_KEY);
      if (saved) {
        const { path, y } = JSON.parse(saved) as { path: string; y: number };
        if (path === window.location.pathname) window.scrollTo(0, y);
        sessionStorage.removeItem(SCROLL_KEY);
      }
    } catch {}
    post({ type: "theme-preview:ready", path: window.location.pathname + window.location.search });

    const remember = () => {
      try {
        sessionStorage.setItem(SCROLL_KEY, JSON.stringify({ path: window.location.pathname, y: window.scrollY }));
      } catch {}
    };

    function onClick(e: MouseEvent) {
      const anchor = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!anchor || anchor.target === "_blank" || e.defaultPrevented) return;
      const url = new URL(anchor.href, window.location.href);
      if (url.origin !== origin || url.pathname.startsWith("/admin")) return;
      if (url.pathname === window.location.pathname && url.hash) return;
      e.preventDefault();
      e.stopPropagation();
      post({ type: "theme-preview:navigate", path: url.pathname + url.search });
    }

    function onMessage(e: MessageEvent) {
      if (e.origin !== origin || typeof e.data !== "object" || !e.data) return;
      if (e.data.type === "theme-editor:before-reload") remember();
      if (e.data.type === "theme-editor:select-section" && typeof e.data.id === "string") {
        document.querySelectorAll("[data-editor-selected]").forEach((el) => el.removeAttribute("data-editor-selected"));
        const wrapper = document.querySelector(`[data-section-id="${CSS.escape(e.data.id)}"]`);
        const target = wrapper?.firstElementChild;
        if (target) {
          target.setAttribute("data-editor-selected", "");
          target.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      }
    }

    document.addEventListener("click", onClick, true);
    window.addEventListener("message", onMessage);
    window.addEventListener("pagehide", remember);
    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("message", onMessage);
      window.removeEventListener("pagehide", remember);
    };
  }, []);

  return null;
}
