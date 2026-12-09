import type { PolicyHandle } from "@/features/content/types";

export const POLICY_TITLES: Record<PolicyHandle, string> = {
  "refund-policy": "Refund policy",
  "privacy-policy": "Privacy policy",
  "terms-of-service": "Terms of service",
  "shipping-policy": "Shipping policy",
  "contact-information": "Contact information",
};

// Generic starting points; owners should review them for their own business and jurisdiction.
export const POLICY_TEMPLATES: Record<PolicyHandle, string> = {
  "refund-policy": `We want you to love what you ordered from {{store.name}}. If something isn't right, you can return it within **30 days** of delivery.

## Eligibility

To be eligible for a return, items must be unused, in the same condition you received them and in their original packaging. You'll also need your order number or proof of purchase.

## Starting a return

Contact us at {{store.email}} with your order number and the items you'd like to return. We'll reply with return instructions. Items sent back without first requesting a return can't be accepted.

## Damaged or incorrect items

Please inspect your order when it arrives and contact us straight away if an item is defective, damaged or not what you ordered, so we can make it right.

## Exceptions

Gift cards and sale items can't be returned unless they arrive faulty.

## Refunds

Once we receive and inspect your return, we'll let you know whether the refund is approved. Approved refunds go back to your original payment method within 10 business days. Your bank or card issuer may take extra time to post it.`,

  "privacy-policy": `This privacy policy describes how {{store.name}} collects, uses and shares your personal information when you visit or make a purchase from our store.

## Information we collect

- **Details you give us:** name, email address, shipping and billing addresses, phone number and order details.
- **Payment information:** payments are processed by our payment provider. We don't store full card numbers.
- **Usage information:** device, browser and pages viewed, collected through cookies and similar technologies.

## How we use your information

- To process and deliver your orders and keep you updated about them.
- To provide customer support.
- To send marketing emails, only if you've agreed to receive them.
- To detect fraud and keep our store secure.
- To improve our store and products.

## Sharing your information

We share information with service providers that help us run the store (hosting, payments, email and shipping). They may only use it to provide those services to us. We may also share information when required by law.

## Your rights

Depending on where you live, you may have the right to access, correct or delete your personal information, or to object to how we use it. Contact us to make a request.

## Contact

Questions about this policy? Email us at {{store.email}}.`,

  "terms-of-service": `These terms of service govern your use of the {{store.name}} website and any purchase you make from us. By using the site or placing an order, you agree to these terms.

## Online store terms

You must be the age of majority where you live to place an order. You may not use our products or site for any illegal purpose.

## Products and pricing

We try to display products, colours and prices accurately, but we can't guarantee every detail is error-free. Prices may change without notice, and we may limit or cancel quantities purchased per person or per order.

## Orders and payment

We reserve the right to refuse or cancel any order. If we cancel an order after you've been charged, we'll refund you in full.

## Returns

Returns are handled under our refund policy.

## Limitation of liability

To the fullest extent permitted by law, {{store.name}} is not liable for any indirect or consequential loss arising from the use of the site or our products.

## Changes to these terms

We may update these terms from time to time. The current version is always available on this page.

## Contact

Questions about these terms? Email us at {{store.email}}.`,

  "shipping-policy": `## Processing time

Orders are processed within 1–2 business days. You'll receive an email with tracking details once your order ships.

## Shipping rates

Shipping rates and delivery estimates are calculated and shown at checkout based on your address and order total.

## International orders

International orders may be subject to import duties and taxes, which are the customer's responsibility.

## Lost or damaged parcels

If your parcel is lost or arrives damaged, contact us at {{store.email}} and we'll help sort it out with the carrier.`,

  "contact-information": `**{{store.name}}**

Email: {{store.email}}

Phone: {{store.phone}}

Address: {{store.address}}`,
};
