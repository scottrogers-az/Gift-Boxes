import type { MailingAddress } from "@/features/shared/types";

export function addressLines(a: MailingAddress): string[] {
  return [
    [a.firstName, a.lastName].filter(Boolean).join(" "),
    a.company,
    a.address1,
    a.address2,
    [a.city, a.provinceCode ?? a.province, a.zip].filter(Boolean).join(" "),
    a.country,
    a.phone,
  ].filter((line): line is string => Boolean(line && line.trim()));
}

export function sameAddress(a: MailingAddress | null, b: MailingAddress | null): boolean {
  return Boolean(a && b && addressLines(a).join("|") === addressLines(b).join("|"));
}

export function AddressLines({ address, empty = "No address provided" }: { address: MailingAddress | null; empty?: string }) {
  const lines = address ? addressLines(address) : [];
  if (lines.length === 0) return <p className="text-sm text-muted-foreground">{empty}</p>;
  return (
    <address className="text-sm leading-relaxed not-italic">
      {lines.map((line, i) => (
        <span key={i} className="block">
          {line}
        </span>
      ))}
    </address>
  );
}
