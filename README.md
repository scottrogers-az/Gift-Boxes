# Your store

A complete, Shopify-style online store you own outright: a storefront on the
**Meridian** theme, a Shopify-like admin at `/admin`, Stripe checkout on your
own Stripe account, and customer accounts. You deploy your own copy and run
everything from the admin. It ships with **Bottle Store**, a sample store you
replace with your own products and branding.

## Start here

1. Open this folder in **VS Code** with **Claude Code**.
2. Type: **`help me set up this project`**

Claude walks you through tools, Firebase, email, running locally and deploying,
and remembers where you got to. Prefer doing it by hand? Follow
[SETUP.md](SETUP.md), which covers the same steps.

## What you get

**Storefront (Meridian theme)**
- Home page built from sections: slideshow, featured collection, collection
  list, image with text, rich text, multicolumn, testimonials, FAQ, newsletter,
  video and more, all editable in the theme editor
- Product pages with image zoom, colour swatches, variant picker, related and
  recently viewed products
- Collection pages with filters (availability, price, type, colour), sort and
  pagination; `/search` plus predictive search in the header
- Cart drawer and cart page, quick view and quick add, discount links
  (`/discount/CODE`)
- Customer accounts at `/account`: details, addresses, orders, wishlist
- Password page to keep the store private until launch

**Admin at `/admin` (Shopify-style)**
- **Home**: setup guide that ticks off as you go, plus sales and order stats
- **Orders**: fulfil with tracking, refund through Stripe (with restock),
  notes, tags and a timeline
- **Products**: unlimited, each with up to 3 options (e.g. size, colour,
  material) and up to 100 variants, media uploads,
  collections, inventory, SEO; **import from a Shopify product CSV** and export
- **Customers**: created automatically from checkout, with order history
- **Discounts**: amount-off order or products, minimums, usage limits, dates
- **Content**: pages, menus, files
- **Online Store**: theme editor with live preview, preferences, password page
- **Marketing**: announcement banner, promo popup, reviews (with Google
  import), promo SMS, newsletter subscribers
- **Email campaigns**: template-based email builder with products, discounts
  and your theme's branding, live preview and test sends; send to all
  subscribers or a customer segment, now or scheduled (QStash); AI images with
  Higgsfield on your own account; an Email Wizard that writes a whole campaign
  from your products (OpenRouter, Claude Opus 5.5 by default); reports with delivery, open, click and
  spam rates plus orders and sales from each email
- **Email automations**: welcome new subscribers (with a discount) and recover
  abandoned checkouts with a link that restores the cart
- **Email consent**: Shopify-style subscribe at checkout, sign-up forms, the
  exit popup and customer accounts; optional double opt-in; one-click
  unsubscribe; customer CSV import from Shopify
- **Not Plugins**: built-in exit popup, sales pop, sticky add-to-cart bar, review requests, quantity breaks, free shipping bar, product and trust badges, and back-in-stock alerts
- **Settings**: store details, users and permissions (owner + staff with
  permission scopes), payments, checkout, shipping zones and rates, taxes,
  notification emails, policies

**Payments**: paste a Stripe restricted key in Settings -> Payments and the
store creates its own Stripe webhook. Checkout is Stripe hosted Checkout,
priced on the server, with your shipping rates, tax and discount codes.
Optionally connect PayPal too (REST app Client ID + Secret) and switch it on to add a
"Pay with PayPal" button to the cart; Stripe stays the main checkout.

## Tech stack

Next.js 15 (App Router) + TypeScript, Firebase (Auth, Firestore, Storage),
Stripe, Resend (email), Twilio (optional SMS), Tailwind CSS v4 + shadcn/ui,
deployed on Vercel.

## Quick start (if your tools and Firebase are ready)

```bash
pnpm install
cp .env.example .env.local   # then fill it in (SETUP.md Phase 2-4)
pnpm run doctor              # checks .env.local
pnpm dev
```

Open http://localhost:3000. **The first account created at `/signup` becomes
the store owner** and lands in the admin.

## Project structure

```
src/
  app/            Routes: storefront (/, /products, /collections, /pages, /policies,
                  /cart, /search, /password), /account, /admin, /api
  components/     Storefront, admin and shared UI (shadcn/ui primitives in ui/)
  features/       One folder per area: products, collections, orders, customers,
                  discounts, settings, themes (Meridian), staff, payments, ...
  lib/            Firebase, money, email, SMS, storage helpers; setup/env-schema.mjs
  config/         Store defaults and the sample store catalogue
public/sample/    Sample store images
firestore.rules   Firestore security rules (deploy with the Firebase CLI)
storage.rules     Storage security rules
```

[CLAUDE.md](CLAUDE.md) explains the architecture in depth.

## Commands

| Command | What it does |
|---|---|
| `pnpm dev` | Start the dev server |
| `pnpm build` | Production build |
| `pnpm start` | Run the production build |
| `pnpm lint` | ESLint |
| `pnpm run doctor` | Check your `.env.local` |
| `pnpm format` | Prettier |

## Deploying

Deploy to **Vercel** from your GitHub repo and add your env vars there.
SETUP.md Phase 7 covers it, including the one thing to get right: set
`NEXT_PUBLIC_APP_URL` to your canonical domain so Stripe's webhook reaches it.

## Troubleshooting

See the troubleshooting table at the end of [SETUP.md](SETUP.md), or ask Claude
Code in this folder.

## License

PolyForm Perimeter 1.0.0. See [LICENSE.md](LICENSE.md). You may run and modify
this store for your own business; you may not resell it as a competing product.
