"use client";

import { AdminCard, AdminCardSection } from "@/components/admin/admin-card";
import { saveCheckoutSettings } from "@/features/settings/server/actions";
import type { CheckoutSettings, FieldRequirement } from "@/features/settings/types";
import { FormMessage, RadioGroup, ToggleRow, useSettingsForm } from "./form-kit";

const REQUIREMENT_OPTIONS: { value: FieldRequirement; label: string }[] = [
  { value: "hidden", label: "Don't include" },
  { value: "optional", label: "Optional" },
  { value: "required", label: "Required" },
];

export function CheckoutSettingsForm({ initial }: { initial: CheckoutSettings }) {
  const form = useSettingsForm(initial, saveCheckoutSettings);
  const { value, update } = form;

  return (
    <>
      {form.saveBar}
      <FormMessage error={form.error} notice={form.notice} />

      <AdminCard title="Customer contact method" description="The contact method customers enter at checkout.">
        <RadioGroup
          name="contactMethod"
          value={value.contactMethod}
          onChange={(contactMethod) => update({ contactMethod })}
          options={[
            { value: "email", label: "Email" },
            { value: "email_or_phone", label: "Phone number or email" },
          ]}
        />
      </AdminCard>

      <AdminCard title="Customer accounts" description="Choose whether customers sign in to check out.">
        <RadioGroup
          name="customerAccounts"
          value={value.customerAccounts}
          onChange={(customerAccounts) => update({ customerAccounts })}
          options={[
            { value: "disabled", label: "Don't use accounts", description: "Customers check out as guests only." },
            { value: "optional", label: "Accounts are optional", description: "Customers can check out with or without an account." },
            { value: "required", label: "Accounts are required", description: "Customers must sign in before checking out." },
          ]}
        />
      </AdminCard>

      <AdminCard title="Customer information" padded={false}>
        <AdminCardSection title="Company name">
          <RadioGroup name="companyField" value={value.companyField} onChange={(companyField) => update({ companyField })} options={REQUIREMENT_OPTIONS} />
        </AdminCardSection>
        <AdminCardSection title="Address line 2 (apartment, unit, etc.)">
          <RadioGroup
            name="addressLine2Field"
            value={value.addressLine2Field}
            onChange={(addressLine2Field) => update({ addressLine2Field })}
            options={REQUIREMENT_OPTIONS}
          />
        </AdminCardSection>
        <AdminCardSection title="Shipping address phone number">
          <RadioGroup name="phoneField" value={value.phoneField} onChange={(phoneField) => update({ phoneField })} options={REQUIREMENT_OPTIONS} />
        </AdminCardSection>
      </AdminCard>

      <AdminCard title="Marketing options">
        <ToggleRow
          label="Pre-select the email marketing checkbox"
          description="Check local law before turning this on; many regions require customers to opt in themselves."
          checked={value.marketingConsentDefault}
          onChange={(marketingConsentDefault) => update({ marketingConsentDefault })}
        />
      </AdminCard>
    </>
  );
}
