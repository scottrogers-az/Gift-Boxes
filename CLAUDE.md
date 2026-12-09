# CLAUDE.md

> **Audience.** This guide is for the owner of this store's code and the AI
> assistant working in it. "Your store" means the owner's brand: when writing
> copy, emails or examples, use their store name (Settings -> General), not
> "Bottle Store", which is only the sample content the store ships with.

## What this is

A single-tenant, Shopify-style online store. One deployment = one store. The
owner deploys their own copy, claims it with the first signup, and configures
everything in the admin at `/admin`, which follows Shopify's structure (Home,
Orders, Products, Customers, Content, Discounts, Online Store, Marketing,
Settings). Data shapes, URLs and theme architecture copy Shopify's model, so new
features slot in as additions rather than redesigns.

## Stack

- Next.js 15 (App Router, Turbopack) + TypeScript, pnpm
- Firebase Authentication (session cookies via `next-firebase-auth-edge`),
  Firestore, Cloud Storage (image uploads; needs the Blaze plan)
- Stripe hosted Checkout on the owner's Stripe account (restricted key pasted in
  the admin); optional PayPal checkout (Orders v2) on the owner's PayPal account
- Resend (email), Twilio (optional promo SMS), Crisp (optional chat), Higgsfield (optional AI
  email images), OpenRouter (optional Email Wizard); all on the owner's own accounts
- Instance telemetry: `src/instrumentation.ts` + the admin layout send a heartbeat
  (`src/features/telemetry`) on boot and daily; `TELEMETRY=off` disables it
- Fulfilment model (Settings -> Fulfilment): own inventory, CJ Dropshipping or Printful,
  one per store (`src/features/fulfillment`); supplier webhooks at
  `/api/webhooks/suppliers/[provider]/[secret]`, daily sync at `/api/suppliers/sync`
  (a QStash schedule)
- Background jobs: Upstash QStash, no Vercel crons. `src/lib/qstash/client.ts` (client,
  `verifyQStashRequest`), `src/features/jobs/` (schedule registry `SCHEDULED_JOBS`,
  `ensureQStashSchedules()` with per-deployment schedule ids, Settings -> Background jobs
  with the "Test QStash" round trip via `/api/jobs/ping`)
- Tailwind CSS v4 + shadcn/ui + Lucide icons
- Hosting: Vercel (the setup guide's default) or Railway (`pnpm build` / `pnpm start`). Off Vercel,
  `NEXT_PUBLIC_APP_URL` has no fallback and must be set, run a single instance (cached storefront
  data lives on the server's disk), and the free shipping bar uses the store's country (no
  Vercel geo header)

## Project structure

```
firestore.rules / storage.rules   Security rules (firebase deploy --only firestore:rules,storage)
scripts/doctor.mjs                `pnpm run doctor`: checks .env.local against the env catalog
.claude/skills/setup/             Guided setup skill ("help me set up this project")
public/sample/                    Sample store images (Bottle Store)
src/
  app/
    (auth)/                       /login, /signup
    (legal)/                      /terms, /privacy
    admin/(shell)/                Admin pages inside the shell (server-side requireStaff gate)
      orders/ products/ collections/ customers/ discounts/ content/ marketing/ not-plugins/
      marketing/ (campaigns/, automations/, reviews/)
      online-store/ (themes, preferences)   settings/ (general, users, payments, checkout,
      fulfillment, shipping, taxes, marketing-email, notifications, policies, background-jobs)
    admin/(editor)/               Full-screen theme editor and email editor (marketing/campaigns/[id]/edit)
    admin/setup/                  "Configure Firebase" page shown when env vars are missing
    account/                      Customer account: details, addresses, orders/, wishlist/
    products/[handle] collections/[handle] pages/[handle] policies/[handle]
    cart/ (recover/[id]: abandoned checkout link) search/ password/ discount/[code]/ orders/ (thank-you, [id] status page)
    unsubscribe/ subscribe/confirm/   Email preferences: signed unsubscribe and double opt-in links
    reviews/write/                Review request link: verified reviews for the products in an order
    api/signup/                   Account creation (owner claim, staff invite, customer)
    api/webhooks/stripe/          The store's Stripe webhook
    api/webhooks/paypal/          The store's PayPal webhook (refunds, disputes, delayed and missed captures)
    api/webhooks/resend/          Resend events (campaign reports, bounce/complaint suppression)
    api/email/                    One-click unsubscribe; QStash campaign dispatch, chunks and automation sends
    api/jobs/ping/ api/ai-images/check/ api/suppliers/sync/ api/reviews/requests/ api/back-in-stock/send/
                                  QStash-signed background jobs
    api/webhooks/suppliers/       CJ / Printful webhooks ([provider]/[secret])
  components/
    admin/                        Admin shell + primitives (AdminPage, AdminCard, ResourceList, SaveBar, MoneyInput, ...)
    storefront/                   Meridian UI: storefront-shell, home-page, header, cart page, ...
    products/ cart/ landing/ auth/ ui/ (shadcn)
    dashboard/                    Customer account shell + Marketing admin cards (banner, popups, reviews, sales pop, SMS)
    sales-pop/                    Storefront social-proof toast
  context/                        Cart, auth, currency and wishlist providers (client)
  hooks/use-auth.ts               Auth hook (role/permissions for UI only)
  config/
    store-defaults.ts             Defaults for the core settings documents (store, payments, checkout, shipping,
                                  taxes, notifications, policies, preferences); feature settings (fulfilment,
                                  marketing email, banner, Not Plugins) keep theirs next to their normalizer
    sample-store/                 Sample catalogue (catalog.json)
    landing.ts                    LANDING_VARIANT: keep it "store"
    version.ts                    APP_VERSION of the template you started from
  features/<domain>/              types.ts, server/ (repo, actions), components/
    products collections inventory orders customers discounts checkout payments
    shipping taxes settings content navigation notifications marketing themes staff admin
    email/                        Campaigns: blocks, renderer, segments, sending, automations, reports, Email Wizard
    ai-images/                    Higgsfield image generation for the email editor
    not-plugins/                  Sticky add to cart, review requests, quantity breaks, free shipping bar, badges, back in stock
    reviews/                      Review requests (scheduling, sending) and verified reviews from the review link
    integrations/                 Slack notifications and signed webhooks (Settings -> Integrations)
    jobs/                         QStash schedules (SCHEDULED_JOBS) and Settings -> Background jobs
    fulfillment/                  Own inventory, CJ Dropshipping or Printful
    analytics shared              Shared types
    telemetry/                    Instance heartbeat (TELEMETRY=off disables it)
  lib/
    auth/                         Session cookie config, post-auth redirect, staff claims
    firebase/                     Client + Admin SDK (isFirebaseConfigured / isAdminConfigured)
    firestore/                    Client-side reads/writes: users, reviews, sales-pop feed, settings
    google/                       Google reviews import (Places API (New))
    money.ts                      Integer minor-unit money helpers
    images.ts                     imageProps() for next/image
    storefront/                   storeHomeHref(), requireStorefrontPreview() (password gate)
    setup/env-schema.mjs          The env var catalog
    qstash/ higgsfield/ openrouter/   Background jobs client + signature check; Higgsfield and OpenRouter API clients
    signed-link.ts rate-limit.ts  Signed email links (unsubscribe, confirm, cart recovery); Firestore rate limiter
    resend/ twilio/ storage/ events/
  middleware.ts                   Session cookies; public paths list
```

## Ownership, roles and permissions

- `appConfig/main` existing = the store is claimed. The **first `/signup`** on a
  fresh deployment becomes **owner** (optionally pinned with
  `BOOTSTRAP_OWNER_EMAIL`); later signups are customers. Staff join by invite
  (Settings -> Users and permissions). Accounts are created server-side
  (`features/staff/server/signup.ts`); Firebase client sign-up should be off.
- Roles live in the Firebase custom claim `role` (`owner` | `staff`, set only by
  the Admin SDK) and in `staff/{uid}` (role, permissions, status).
- Staff permissions are Shopify-style scopes (`features/staff/permissions.ts`):
  orders, products, inventory, customers, discounts, content, online_store,
  marketing, analytics, settings, staff. The owner holds all.
- **Authorize on the server only**: `requireStaff()` / `requirePermission(scope)`
  in pages and server actions, `authorizeApiRequest(request, scope)` in route
  handlers (`features/staff/server/access.ts`). `useAuth()` role/permissions are
  for showing or hiding UI only.
- `firestore.rules` mirrors this with `can(scope)`; `storage.rules` checks the
  role claim plus the staff doc (cross-service rules).

## Where store settings live

Store configuration is data, not code. Each admin page reads and writes one
Firestore document; defaults for the core settings come from `src/config/store-defaults.ts`,
the others from their feature (for example `features/not-plugins/*.ts`).

| Admin page | Firestore |
|---|---|
| Settings -> General | `settings/store` |
| Settings -> Payments | `settings/payments` (public meta) + `private/stripeConnection` (key, webhook secret); PayPal: `settings/paypal` + `private/paypalConnection` (client id, secret, env, webhook id) |
| Settings -> Checkout | `settings/checkout` |
| Settings -> Shipping and delivery | `settings/shipping` |
| Settings -> Taxes and duties | `settings/taxes` |
| Settings -> Notifications | `settings/notifications` |
| Settings -> Policies | `settings/policies` |
| Settings -> Fulfilment | `settings/fulfillment` + `private/supplierConnection`; supplier orders in `supplierOrders` |
| Settings -> Background jobs | `appConfig/jobs` (QStash test result, registered schedules) |
| Settings -> Users and permissions | `staff/{uid}`, `invites/{id}` |
| Online Store -> Themes / editor | `themes/meridian` (+ draft `themes/meridian/drafts/current`) |
| Online Store -> Preferences | `settings/preferences` + `private/storefrontPassword` |
| Content | `pages`, `menus`, `files` |
| Products / Collections / Inventory | `products`, `collections`, `inventoryAdjustments` |
| Orders / Customers / Discounts | `orders`, `customers`, `discounts` (+ `discountUsages`) |
| Marketing | `settings/banner`, `settings/modals`, `settings/salesPop`, `reviews` (+ `reviewContacts`), `subscribers` |
| Settings -> Marketing email | `settings/marketingEmail` (double opt-in, footer address, AI budget) |
| AI images (email editor) | `aiImageJobs`, `appConfig/aiImages` (monthly spend), Storage `ai/{jobId}/` |
| Marketing -> Automations | `emailAutomations/{type}` (+ `sends`, `recent`); the email is an `emailCampaigns` doc with `automation` set |
| Marketing -> Campaigns | `emailCampaigns` (+ `recipients`, `chunks`), `emailTemplates`, `customerSegments` (Storage `email/{campaignId}/…`) |
| Email Wizard | `emailWizards` (AI spend shares `appConfig/aiImages`) |
| Not Plugins | `settings/{stickyCart, reviewRequests, quantityBreaks, freeShippingBar, productBadges, backInStock}` (exit popup = `settings/modals`, sales pop = `settings/salesPop`); `reviewRequests`, `backInStockRequests`, `backInStockProducts` |
| Email consent | `customers/{id}.emailMarketingConsent` (state + source), `emailSuppressions`, `rateLimits` |
| Home setup guide | computed from the above; dismissal in `appConfig/setupGuide` |

Settings documents use `defineSettingsDoc(docId, defaults, normalize)`
(`features/settings/server/settings-doc.ts`): cached reads tagged
`settings:<docId>`, and `save()` normalizes, writes and revalidates the
storefront.

## Theme engine (Meridian)

- **Data**: `themes/meridian` = `{ settings, templates: { index, product, collection,
  collections, page, cart, search, 404, password }, groups: { header, footer } }`. Each
  template/group is `{ sections: [{ id, type, settings, blocks: [...], disabled? }], order }`
  (Shopify Online Store 2.0). Until the first editor save, `DEFAULT_THEME`
  (`features/themes/defaults.ts`) is served from code. Every read goes through
  `normalizeTheme()`, which drops unknown types and coerces settings to their schema.
- **Rendering**: storefront pages call `requireStorefrontPreview()` (password gate), build
  a context with `storefrontContext(template, searchParams, {...})` and render
  `<TemplatePage context={...} />`. Sections style themselves with scheme tokens
  (`bg-background`, `text-foreground`, `btn btn-primary`, `.page-width`); never
  hardcode colours.
- **Editor**: `/admin/online-store/themes/meridian/editor`. Edits save to a staff-only
  draft; the preview iframe renders `?themePreview=draft`; Save publishes. In the preview, a
  section that renders nothing shows a dashed placeholder so it can still be selected.
- **Theme styles** (`features/themes/theme-styles.ts`): Meridian, Classic, Bold and Luxe, picked at
  the top of the Theme settings tab. A style overwrites the settings listed in `STYLE_KEYS` (colour
  schemes, fonts, type scale, layout, buttons, product cards). A new theme setting that styles
  should control goes in `STYLE_KEYS` and gets a value in every style.

### Adding a section

1. Create `src/features/themes/sections/<type>.tsx` exporting `schema: SectionSchema`
   (`type`, `name`, `settings`, optional `blocks`/`maxBlocks`, `presets`,
   `templates`/`groups`) and `Component({ section, context })`. Read values with
   `settingText` / `settingNumber` / `settingBool`; wrap content in `SectionShell`.
2. Add it to `MODULES` in `src/features/themes/sections/index.ts`. The editor builds
   its forms from the schema; no editor changes needed.
3. Interactive parts go in a `"use client"` component under `src/components/storefront/`.
4. To ship it on a default page, add it to the template in `defaults.ts`.

Setting types: `text`, `textarea`, `richtext`, `image`, `url`, `color`, `color_scheme`,
`font`, `select`, `range`, `checkbox`, `collection`, `product`, `menu`, `header`.

## Payments

- The owner pastes a Stripe **restricted key** in Settings -> Payments. The store
  verifies it and creates a webhook endpoint on their Stripe account at
  `getAppUrl()` + `/api/webhooks/stripe` (`NEXT_PUBLIC_APP_URL`, which must be the
  canonical, non-redirecting domain), storing the key and signing secret in
  `private/stripeConnection`. On localhost the owner pastes a `stripe listen` secret.
- Required key permissions and webhook events: `features/payments/constants.ts`.
- `getStoreStripe()` returns the connected client (or `STRIPE_SECRET_KEY` while
  nothing is connected, for local testing), or null.

## Checkout and orders

- `startCheckoutAction` re-reads variants from Firestore, prices them in the store
  currency as Stripe `price_data`, applies quantity breaks (Not Plugins) to line prices,
  adds shipping options from the zones, optional Stripe Tax and discount codes, and writes
  a `checkouts/{id}` snapshot. The client is never trusted for prices. The cart shows the
  same quantity break prices from `quantityBreakPricesAction`, so change both together.
- Opening Checkout holds tracked stock and limited discount codes (`checkout/server/holds.ts`,
  `stockHolds`, `discountHolds`) until the session expires or the order's side effects
  release them.
- `processCheckoutSession()` (`features/orders/server/checkout-completed.ts`) creates
  the order, called from the webhook and, as a fallback, from the thank-you page.
  **Idempotent**: the order id is the checkout id, created in a transaction with the
  order-number counter; each side effect (inventory, customer upsert, discount usage,
  confirmation email, `order.paid` event) flips a `sideEffects.*` flag in the
  transaction that performs it, so retries resume safely.
- PayPal (optional, `features/paypal/`): Settings -> Payments takes a REST app's Client ID + Secret (live or
  sandbox detected), registers the webhook and has an on/off switch. When on (and the currency is one PayPal takes,
  and Stripe automatic tax is off) the cart shows "Pay with PayPal": the shopper picks a shipping country and rate
  first (PayPal can't reprice shipping), `startPaypalCheckoutAction` prices and holds like Stripe
  (`checkout/server/prepare.ts`) and redirects to PayPal; `/orders/thank-you?gateway=paypal&token=` (or the
  `CHECKOUT.ORDER.APPROVED` webhook) captures only while the checkout is open, not superseded, under 34 minutes old,
  for the same amount and shipping to a country the chosen zone covers, then `insertOrder` builds the order. Refunds
  from the order page go through PayPal (idempotent per dialog). PayPal checkouts aren't covered by the abandoned
  checkout automation.
- Refunds are recorded once per Stripe or PayPal refund id (`recordRefund`), whether the admin
  action or the gateway's webhook arrives first. `async_payment_failed` voids the order
  and reverses side effects once each.
- Customers are keyed by a hash of the lowercased email, so guest checkouts upsert.
- Guests open their order with the `?key=` status link. While signed out, the thank-you
  and status pages offer "Create account" / "Log in" links carrying `?order=&key=`
  (`features/orders/claim.ts`); after sign-in `claimOrderAction`
  (`features/orders/server/claim.ts`) links that order to the account when the emails
  match. Emails aren't verified, so the status key is the proof of ownership. Hidden when
  Settings -> Checkout -> Customer accounts is "Don't use accounts".
- `orders` and `customers` are staff-only in the rules. Everything else commerce-related
  (`discounts`, `checkouts`, `counters`, `discountUsages`, `stockHolds`, `discountHolds`,
  `supplierOrders`, the email and Not Plugins collections) is Admin SDK only: the rules end with
  a deny-all match.

## Conventions

- **Money** is integer minor units plus a currency code; use `src/lib/money.ts`
  (`formatMoney`, `toMinor`, `fromMinor`) and the admin `MoneyInput`.
- **Writes go through server actions** that start with `requirePermission(scope)` and
  use the Admin SDK; rules deny client writes to commerce data. Call `revalidateTag`
  for cached reads you change.
- Storefront "home" links use `storeHomeHref()`, never a hardcoded `/`.
- Images: `<Image {...imageProps(src)} ... />` (`src/lib/images.ts`). Media `src` is a
  `/sample/...` path, a Storage URL or any https URL (rendered unoptimized).
- Rich text from the admin is sanitized on write (`sanitizeHtml`); render with
  `RichText`.
- Every integration has an `is*Configured()` helper; degrade gracefully when env vars
  are missing.
- New admin pages use `src/components/admin/` primitives and get an entry in
  `src/features/admin/nav.ts`. Paginated lists keep tabs/search/page in the URL
  (`useListParams`).
- `"use client"` for client components, `import "server-only"` for server modules,
  `@/` imports, `cn()` for class names. Keep comments minimal.
- Env vars: add new ones to `src/lib/setup/env-schema.mjs` and `.env.example`.

## Onboarding guide (for Claude Code)

When the user asks to set up this project ("help me set up this project", `/setup`),
use the **setup skill** in `.claude/skills/setup/SKILL.md`. It is resumable through
`.store-setup.json` (progress only, never secrets), offers a CLI or console path, and
falls back to [SETUP.md](SETUP.md), which is the source of truth for every step.
Phases: prereqs -> firebase -> secrets -> localVerify -> deploy -> handoff to the
in-app setup guide at `/admin`. Read env var names from
`src/lib/setup/env-schema.mjs`; never hardcode them. `pnpm run doctor` checks
`.env.local`.

Orient yourself before the first step, so you can explain what each account is for and
which optional services the owner can skip: this file, SETUP.md's overview and phase list,
`src/lib/setup/env-schema.mjs` (which feature each env var group powers, required or optional)
and the admin setup guide's tasks (`getSetupGuide` in `src/features/admin/server/home.ts`),
which is where the owner goes next. Don't read the whole codebase up front; open a feature's
code when the owner asks about it or something doesn't work.

## Common tasks

- **Add a store setting**: add the field to the type in `features/settings/types.ts`,
  its default in `src/config/store-defaults.ts`, validation in
  `features/settings/normalize.ts`, an input in the matching form under
  `features/settings/components/`, and read it with the doc's `load()`. The save
  action and caching already exist.
- **Add a homepage section**: see "Adding a section" above; add it on the home page
  from the theme editor.
- **Add or change an email**: templates are edited in Settings -> Notifications.
  A new template needs an id in `NOTIFICATION_TEMPLATE_IDS`
  (`features/notifications/types.ts`), meta, variables and default copy in
  `features/notifications/templates.ts`, and a `sendNotification({ id, to, vars })`
  call where it should fire (see `features/orders/server/notify.ts`).
- **Add an admin page**: page under `src/app/admin/(shell)/`, gate it with
  `requirePermission`, add a nav entry.
- **Change security rules**: edit `firestore.rules` / `storage.rules`, then
  `firebase deploy --only firestore:rules,storage`.

## Commands

`pnpm dev`, `pnpm build`, `pnpm start`, `pnpm lint`, `pnpm format`,
`pnpm run doctor`.

## Troubleshooting

See the table at the end of [SETUP.md](SETUP.md).
