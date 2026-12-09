import "server-only";

import type { IntegrationEventType } from "../types";
import type { EventData } from "./payloads";

function esc(value: unknown): string {
  return String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function link(url: unknown, label: string): string {
  return typeof url === "string" && url ? ` · <${url}|${label}>` : "";
}

function place(data: EventData): string {
  const a = data.shippingAddress as { city?: string | null; countryCode?: string | null } | null;
  return [a?.city, a?.countryCode].filter(Boolean).join(", ");
}

/** One line of Slack mrkdwn per event. */
export function slackText(type: IntegrationEventType, data: EventData): string {
  const order = esc(data.name);
  const who = esc(data.customerName ?? data.email ?? "");
  const test = data.testMode ? "🧪 Test " : "";
  switch (type) {
    case "order.paid": {
      const items = (data.lineItems as { title: string; quantity: number }[] | undefined) ?? [];
      const summary = items
        .slice(0, 3)
        .map((l) => `${esc(l.title)} ×${l.quantity}`)
        .join(", ");
      const more = items.length > 3 ? ` +${items.length - 3} more` : "";
      const head = [`🛒 *${test}${test ? "order" : "New order"} ${order}*`, esc(data.totalFormatted), who, esc(place(data))]
        .filter(Boolean)
        .join(" · ");
      return `${head}\n${summary}${more}${link(data.adminUrl, "View order")}`;
    }
    case "order.fulfilled": {
      const f = data.fulfillment as { trackingCompany: string | null; trackingNumber: string | null } | null;
      const tracking = f?.trackingNumber ? ` · tracking ${esc(f.trackingNumber)}${f.trackingCompany ? ` (${esc(f.trackingCompany)})` : ""}` : "";
      return `📦 *${order} fulfilled*${who ? ` · ${who}` : ""}${tracking}${link(data.adminUrl, "View order")}`;
    }
    case "order.refunded":
      return `↩️ *${order} refunded* ${esc(data.refundAmountFormatted ?? "")}${who ? ` · ${who}` : ""}${link(data.adminUrl, "View order")}`;
    case "order.cancelled":
      return `❌ *${order} cancelled*${data.cancelReason ? ` (${esc(String(data.cancelReason).replace(/_/g, " "))})` : ""}${link(data.adminUrl, "View order")}`;
    case "customer.created": {
      const name = [data.firstName, data.lastName].filter(Boolean).map(esc).join(" ");
      return `👋 *New customer*${name ? ` ${name}` : ""} · ${esc(data.email)}${link(data.adminUrl, "View customer")}`;
    }
    case "inventory.low": {
      const title = [data.productTitle, data.variantTitle].filter(Boolean).map(esc).join(" / ");
      return `⚠️ *Low stock* ${title || "A product"} · ${esc(data.available)} left${link(data.adminUrl, "View product")}`;
    }
    default:
      return `${esc(type)}${link(data.adminUrl, "View")}`;
  }
}
