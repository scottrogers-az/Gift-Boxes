# Phase: handoff

The last phase. Everything the store needs to **run** is done. Setting up the
store itself (payments, products, theme, shipping, policies) happens in the
admin, like Shopify, not in this terminal.

## Step 1: Hand off to the setup guide

Say it in one short message:

> Your store is live at `<url>`. Sign in at `<url>/login` with your owner
> account and open **Home** in the admin (`/admin`). The **setup guide** there
> walks you through the rest, and ticks each task off as you finish it:
> name your store, add products, customise your theme, set up payments,
> review shipping, add policies, place a test order and remove your store
> password.

## Step 2: Point out the ones that need care

Briefly, once:

1. **Payments** (Settings -> Payments): create a Stripe **restricted key** in
   test mode with the permissions listed on that page, paste it, and the store
   creates its own Stripe webhook. Connect on the live site, not localhost
   (Stripe can't reach localhost). Switch to a live key when ready to sell.
2. **Test order**: with the test key, buy something using Stripe's test card
   `4242 4242 4242 4242`, then check it appears in Orders.
3. **Background jobs** (only if they set the QStash keys): Settings ->
   Background jobs -> **Test QStash**. It proves QStash can reach the live store
   and registers the store's schedules (there are no Vercel crons).

## Step 3: Offer help in the terminal

> If you'd rather, tell me which step you're on and I'll walk you through it,
> or add features to the code with you.

## Step 4: Close out

Leave the user with three things:

1. **Where config lives**: `.env.local` locally, Vercel environment variables
   in production. Store settings live in the admin (Firestore), not in code.
2. **`pnpm run doctor`** checks env vars any time.
3. **SETUP.md** "Keeping your store up to date" explains pulling in template
   updates later.

Then stop. Don't re-list optional services or suggest more work.

## Done when

The user has been handed off. Mark `handoff` `done`. Setup is complete.
