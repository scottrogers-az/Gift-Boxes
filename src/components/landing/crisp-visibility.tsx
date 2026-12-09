"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { CRISP_HIDDEN_PATH } from "./crisp-paths";

declare global {
  interface Window {
    $crisp?: unknown[][];
  }
}

/** Hides the chat bubble on the editors and shows it again elsewhere (client-side navigation keeps the widget loaded). */
export function CrispVisibility() {
  const pathname = usePathname() ?? "";
  useEffect(() => {
    if (!window.$crisp) return;
    window.$crisp.push([
      "do",
      CRISP_HIDDEN_PATH.test(pathname) ? "chat:hide" : "chat:show",
    ]);
  }, [pathname]);
  return null;
}
