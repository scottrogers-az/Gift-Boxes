import {
  Heart,
  Leaf,
  Lock,
  RotateCcw,
  ShieldCheck,
  Truck,
  type LucideIcon,
} from "lucide-react";
import {
  PAYMENT_METHODS,
  type Guarantee,
  type GuaranteeIcon,
  type PaymentMethodId,
} from "@/features/not-plugins/product-badges";

const ICONS: Record<GuaranteeIcon, LucideIcon> = {
  truck: Truck,
  returns: RotateCcw,
  lock: Lock,
  shield: ShieldCheck,
  leaf: Leaf,
  heart: Heart,
};

/** Not Plugins → Product badges: guarantees and accepted payment methods under the buy buttons. */
export function TrustBadges({
  guarantees,
  paymentMethods,
}: {
  guarantees: Guarantee[];
  paymentMethods: PaymentMethodId[];
}) {
  const methods = PAYMENT_METHODS.filter((m) => paymentMethods.includes(m.id));
  if (guarantees.length === 0 && methods.length === 0) return null;
  return (
    <div className="border-border space-y-3 border-t pt-4">
      {guarantees.length > 0 && (
        <ul className="space-y-2 text-sm">
          {guarantees.map((g) => {
            const Icon = ICONS[g.icon];
            return (
              <li
                key={`${g.icon}-${g.text}`}
                className="flex items-center gap-2.5"
              >
                <Icon
                  className="size-4 shrink-0"
                  strokeWidth={1.6}
                  aria-hidden
                />
                {g.text}
              </li>
            );
          })}
        </ul>
      )}
      {methods.length > 0 && (
        <ul
          className="flex flex-wrap gap-1.5"
          aria-label="Accepted payment methods"
        >
          {methods.map((m) => (
            <li
              key={m.id}
              title={m.label}
              className="border-border text-muted-foreground rounded border px-2 py-0.5 text-[11px] font-semibold tracking-wide"
            >
              {m.chip}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
