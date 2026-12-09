import Script from "next/script";
import { CrispVisibility } from "./crisp-visibility";
import { CRISP_HIDDEN_PATH } from "./crisp-paths";

/**
 * Loads the Crisp chat widget when NEXT_PUBLIC_CRISP_WEBSITE_ID is set.
 * Renders nothing when unconfigured — the app still works without chat. Not loaded inside frames
 * (the theme editor's preview), so the editor doesn't show two bubbles.
 *
 * The Crisp Website ID is intentionally a public value: it is baked into
 * every page Crisp serves, so NEXT_PUBLIC_* exposure is expected.
 */
export function CrispChat() {
  const websiteId = process.env.NEXT_PUBLIC_CRISP_WEBSITE_ID;
  if (!websiteId) return null;

  return (
    <>
      <Script id="crisp-chat" strategy="afterInteractive">
        {`
        if (window.self === window.top) {
        window.$crisp = [];
        window.CRISP_WEBSITE_ID = ${JSON.stringify(websiteId)};
        if (new RegExp(${JSON.stringify(CRISP_HIDDEN_PATH.source)}).test(location.pathname)) window.$crisp.push(["do", "chat:hide"]);
        if (new URLSearchParams(location.search).get("chat") === "1") window.$crisp.push(["do", "chat:open"]);
        (function () {
          var d = document;
          var s = d.createElement("script");
          s.src = "https://client.crisp.chat/l.js";
          s.async = 1;
          d.getElementsByTagName("head")[0].appendChild(s);
        })();
        }
      `}
      </Script>
      <CrispVisibility />
    </>
  );
}
