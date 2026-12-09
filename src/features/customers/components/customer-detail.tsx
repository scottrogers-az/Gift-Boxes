"use client";

import Link from "next/link";
import { AdminCard, AdminCardSection } from "@/components/admin/admin-card";
import { AdminLayoutColumns, AdminPage } from "@/components/admin/admin-page";
import { AddressLines } from "@/components/admin/address-lines";
import { AdminBadge } from "@/components/admin/status-badge";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { formatDate, formatDateTime } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { FormMessage, NativeSelect, useSettingsForm } from "@/features/settings/components/form-kit";
import { TagInput } from "@/features/products/components/form-fields";
import { OrderStateBadges } from "@/features/orders/components/admin/order-badges";
import type { Order } from "@/features/orders/types";
import type { Customer, MarketingConsentState } from "@/features/customers/types";
import { updateCustomerAction } from "@/features/customers/server/actions";
import { CONSENT_LABELS, CONSENT_SOURCE_LABELS, customerDisplayName, customerLocation } from "@/features/customers/display";

const RECENT_ORDERS = 10;
const CONSENT_OPTIONS = (Object.keys(CONSENT_LABELS) as MarketingConsentState[]).map((value) => ({
  value,
  label: CONSENT_LABELS[value],
}));

const ACCOUNT_LABELS: Record<Customer["state"], string> = {
  enabled: "Has an account",
  disabled: "Account disabled",
  invited: "Invited to create an account",
  guest: "Guest (no account)",
};

interface CustomerDetailProps {
  customer: Customer;
  orders: Order[];
  currencyCode: string;
  timeZone: string;
}

export function CustomerDetail({ customer, orders, currencyCode, timeZone }: CustomerDetailProps) {
  const form = useSettingsForm(
    { note: customer.note ?? "", tags: customer.tags, emailMarketingConsent: customer.emailMarketingConsent.state },
    (value) => updateCustomerAction(customer.id, value),
  );
  const { value, update } = form;
  const name = customerDisplayName(customer);
  const location = customerLocation(customer);
  const lastOrder = orders[0] ?? null;
  const averageOrder = customer.ordersCount > 0 ? Math.round(customer.amountSpent / customer.ordersCount) : 0;

  const main = (
    <>
      <FormMessage error={form.error} notice={form.notice} />
      <AdminCard padded={false}>
        <div className="grid grid-cols-3 divide-x text-sm">
          <div className="px-4 py-3">
            <p className="text-xs text-muted-foreground">Amount spent</p>
            <p className="mt-0.5 font-semibold">{formatMoney(customer.amountSpent, currencyCode)}</p>
          </div>
          <div className="px-4 py-3">
            <p className="text-xs text-muted-foreground">Orders</p>
            <p className="mt-0.5 font-semibold">{customer.ordersCount}</p>
          </div>
          <div className="px-4 py-3">
            <p className="text-xs text-muted-foreground">Average order</p>
            <p className="mt-0.5 font-semibold">{formatMoney(averageOrder, currencyCode)}</p>
          </div>
        </div>
      </AdminCard>

      <AdminCard
        title="Orders"
        description={lastOrder ? `Last order placed ${formatDateTime(lastOrder.createdAt, timeZone)}` : undefined}
        padded={false}
        actions={
          orders.length > RECENT_ORDERS ? (
            <Link
              href={`/admin/orders?q=${encodeURIComponent(customer.email)}`}
              className="text-[13px] text-sky-700 hover:underline dark:text-sky-400"
            >
              View all orders
            </Link>
          ) : undefined
        }
      >
        {orders.length === 0 ? (
          <p className="border-t px-4 py-6 text-center text-sm text-muted-foreground">This customer hasn&apos;t placed any orders yet.</p>
        ) : (
          <ul className="divide-y border-t">
            {orders.slice(0, RECENT_ORDERS).map((order) => (
              <li key={order.id}>
                <Link
                  href={`/admin/orders/${order.id}`}
                  className="flex flex-wrap items-center gap-2 px-4 py-3 text-sm transition-colors hover:bg-neutral-50 dark:hover:bg-neutral-900"
                >
                  <span className="font-semibold">{order.name}</span>
                  <OrderStateBadges order={order} />
                  <span className="ml-auto text-muted-foreground">{formatDate(order.createdAt, timeZone)}</span>
                  <span className="w-24 text-right">{formatMoney(order.totals.total, order.currencyCode)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </AdminCard>

      <AdminCard title="Notes" description="Only staff can see notes.">
        <Textarea
          aria-label="Customer note"
          value={value.note}
          rows={3}
          placeholder="Add a note about this customer"
          onChange={(e) => update({ note: e.target.value })}
        />
      </AdminCard>
    </>
  );

  const aside = (
    <>
      <AdminCard title="Customer" padded={false}>
        <AdminCardSection title="Contact information">
          <a href={`mailto:${customer.email}`} className="block truncate text-sm text-sky-700 hover:underline dark:text-sky-400">
            {customer.email}
          </a>
          <p className="text-sm text-muted-foreground">{customer.phone || "No phone number"}</p>
        </AdminCardSection>
        <AdminCardSection title="Addresses">
          {customer.addresses.length === 0 ? (
            <AddressLines address={null} />
          ) : (
            <ul className="space-y-3">
              {customer.addresses.map((address) => (
                <li key={address.id}>
                  {address.id === customer.defaultAddressId && customer.addresses.length > 1 && (
                    <p className="mb-0.5 text-xs font-medium text-muted-foreground">Default address</p>
                  )}
                  <AddressLines address={address} />
                </li>
              ))}
            </ul>
          )}
        </AdminCardSection>
        <AdminCardSection title="Marketing">
          <Label htmlFor="email-consent" className="mb-1.5 text-[13px] font-normal">
            Email
          </Label>
          <NativeSelect
            id="email-consent"
            value={value.emailMarketingConsent}
            options={CONSENT_OPTIONS}
            onChange={(e) => update({ emailMarketingConsent: e.target.value as MarketingConsentState })}
          />
          {customer.emailMarketingConsent.updatedAt && (
            <p className="mt-1.5 text-xs text-muted-foreground">
              Email consent last changed {new Date(customer.emailMarketingConsent.updatedAt).toLocaleDateString()}
              {customer.emailMarketingConsent.source && ` (${CONSENT_SOURCE_LABELS[customer.emailMarketingConsent.source]})`}
            </p>
          )}
          <p className="mt-1.5 text-xs text-muted-foreground">
            SMS: {CONSENT_LABELS[customer.smsMarketingConsent.state].toLowerCase()}
          </p>
          <p className="mt-1.5 text-xs text-muted-foreground">
            Only change consent when the customer has asked you to; marketing laws require their permission.
          </p>
        </AdminCardSection>
      </AdminCard>

      <AdminCard title="Tags">
        <TagInput id="customer-tags" value={value.tags} onChange={(tags) => update({ tags })} placeholder="Add a tag" />
      </AdminCard>
    </>
  );

  return (
    <AdminPage
      title={name}
      titleMetadata={<AdminBadge>{ACCOUNT_LABELS[customer.state]}</AdminBadge>}
      subtitle={[location, `Customer since ${formatDate(customer.createdAt, timeZone)}`].filter(Boolean).join(" · ")}
      backHref="/admin/customers"
      backLabel="Customers"
    >
      {form.saveBar}
      <AdminLayoutColumns main={main} aside={aside} />
    </AdminPage>
  );
}
