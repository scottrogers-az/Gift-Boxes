import "server-only";

import { getResend, getResendFrom } from "@/lib/resend/client";

// Mailbox providers reject bulk mail "from" their own domains (DMARC), so these can't be senders.
const PUBLIC_DOMAINS = new Set([
  "gmail.com", "googlemail.com", "yahoo.com", "ymail.com", "hotmail.com", "outlook.com", "live.com",
  "msn.com", "icloud.com", "me.com", "aol.com", "proton.me", "protonmail.com", "gmx.com", "mail.com",
]);

export type SenderState = "not_configured" | "public_domain" | "verified" | "pending" | "failed" | "not_added" | "unknown";

export interface SenderStatus {
  state: SenderState;
  address: string | null;
  domain: string | null;
  detail: string;
  /** Resend's per-domain tracking switches, when the key can read the domain. */
  tracking: { domainId: string; open: boolean; click: boolean } | null;
}

export async function getSenderStatus(): Promise<SenderStatus> {
  const resend = getResend();
  const from = getResendFrom();
  if (!resend || !from) {
    return { state: "not_configured", address: null, domain: null, detail: "Set RESEND_API_KEY and RESEND_FROM_EMAIL to send email.", tracking: null };
  }
  const address = (/<([^>]+)>/.exec(from)?.[1] ?? from).trim().toLowerCase();
  const domain = address.split("@")[1] ?? null;
  if (!domain) return { state: "unknown", address, domain, detail: "RESEND_FROM_EMAIL isn't a valid address.", tracking: null };
  if (PUBLIC_DOMAINS.has(domain)) {
    return { state: "public_domain", address, domain, detail: `Marketing email can't be sent from a ${domain} address. Use an address on your own domain.`, tracking: null };
  }
  try {
    const { data, error } = await resend.domains.list();
    if (error || !data) {
      return { state: "unknown", address, domain, detail: "Your Resend key can only send, so the domain status can't be read here. Check it in the Resend dashboard.", tracking: null };
    }
    const match = data.data.find((d) => d.name === domain);
    if (!match) return { state: "not_added", address, domain, detail: `Add and verify ${domain} in Resend (Domains).`, tracking: null };
    const tracking = { domainId: match.id, open: match.open_tracking === true, click: match.click_tracking === true };
    if (match.status === "verified") {
      return { state: "verified", address, domain, detail: `${domain} is verified. Add a DMARC record to your DNS too if you haven't.`, tracking };
    }
    if (match.status === "failed" || match.status === "partially_failed") {
      return { state: "failed", address, domain, detail: `${domain} failed verification in Resend. Check its DNS records.`, tracking };
    }
    return { state: "pending", address, domain, detail: `${domain} isn't verified yet. Finish adding its DNS records in Resend.`, tracking };
  } catch {
    return { state: "unknown", address, domain, detail: "Couldn't reach Resend to check the domain.", tracking: null };
  }
}
