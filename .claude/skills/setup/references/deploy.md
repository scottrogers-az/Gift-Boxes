# Phase: deploy

Covers SETUP.md Phase 7. The repo is already on the user's GitHub (Phase 1
created it with `gh repo create`). Commit and push any local changes first.

Ask which host they want: **Vercel** (default, Steps 1 to 6) or **Railway** (from $5 a
month; follow "Railway instead" at the end, then Steps 4b to 6).

## Step 1: Create the Vercel project

**Dashboard (works for everyone):** vercel.com -> Add New -> Project -> import
their store repo -> framework Next.js (detected) -> open **Environment
Variables** before the first deploy.

**CLI path:**

```bash
vercel login
vercel link
```

## Step 2: Environment variables

Push every variable that is set in `.env.local`, driven by
`src/lib/setup/env-schema.mjs` (never a hardcoded list), to the Production
environment:

- Dashboard: paste the `.env.local` contents into the first key field (Vercel
  splits them), then fix the two values below.
- CLI: `vercel env add <NAME> production` per variable, piping the value in.
  Never print secrets into the conversation.

Two values differ from `.env.local`:

| Variable | Production value |
|---|---|
| `NEXT_PUBLIC_APP_URL` | the store's **canonical** URL: the exact domain visitors end up on, `https://`, no trailing slash. For now the `*.vercel.app` URL; update when a custom domain is added. |
| `FIREBASE_ADMIN_PRIVATE_KEY` | the key with its `\n` escapes, **without** the surrounding double quotes |

Don't push `STRIPE_SECRET_KEY` / `STRIPE_WEBHOOK_SECRET`: a deployed store
connects Stripe in the admin.

## Step 3: Deploy

Dashboard: **Deploy**. CLI: `vercel deploy --prod`.

Then confirm `NEXT_PUBLIC_APP_URL` matches the live URL. `NEXT_PUBLIC_*`
values are built into the app, so after changing one, **redeploy** (Deployments
-> ... -> Redeploy, or `vercel deploy --prod` again).

Store the live URL as `url` on the phase in `.store-setup.json`.

## Step 4: Custom domain (optional now, needed before launch)

Vercel -> Project -> Settings -> Domains -> add the domain and follow its DNS
instructions. If they add both `example.com` and `www.example.com`, Vercel
redirects one to the other: set `NEXT_PUBLIC_APP_URL` to the one that **is not
redirected**, then redeploy.

Why it matters: when Stripe is connected, the store registers its webhook at
`NEXT_PUBLIC_APP_URL` + `/api/webhooks/stripe`. Stripe does not follow
redirects, so a webhook on the redirecting domain never arrives and orders
only appear when the customer reaches the thank-you page. If the domain
changes after Stripe is connected, reconnect in Settings -> Payments so the
webhook moves to the new URL. The same goes for the Resend webhook (below) and
QStash: after a domain change, update the Resend webhook URL and click Test QStash
again in Settings -> Background jobs so the schedules move too.

## Step 4b: Resend webhook (optional, if Resend is set up)

Offer it once: Resend -> Webhooks -> add `NEXT_PUBLIC_APP_URL` +
`/api/webhooks/resend` with the events `email.delivered`, `email.opened`,
`email.clicked`, `email.bounced` and `email.complained`, then add its signing
secret to Vercel as `RESEND_WEBHOOK_SECRET` and redeploy. It powers campaign
reports (delivery, opens, clicks) and stops marketing email to addresses that
bounce or mark it as spam.

## Step 5: Firebase authorized domain

Firebase console -> Authentication -> Settings -> Authorized domains -> add the
Vercel domain and any custom domain. Email/password sign-in works without it,
but Firebase needs it for any redirect-based sign-in added later.

## Step 6: Check it

Open the live URL: the storefront loads. If the owner account was created
locally against the same Firebase project, they can sign in at `/login`
straight away; the store is already claimed.

`pnpm run doctor -- --prod` checks env vars in a shell where they are exported
(CI); it isn't needed here.

## Railway instead

Follow SETUP.md "Deploying to Railway instead". In short: New Project -> Deploy from
GitHub repo -> Variables -> Raw Editor (paste `.env.local`, same two fixes as the table
above, no Stripe env keys) -> Settings -> Networking -> Generate Domain -> set
`NEXT_PUBLIC_APP_URL` to it and redeploy. Stress two things: `NEXT_PUBLIC_APP_URL` **must**
be set (there's no Vercel fallback; email links, QStash and Stripe redirects need it), and
the service stays at **one replica** (cached storefront data is on the server's disk).
Store the live URL as `url` on the phase, then do Steps 4b, 5 and 6.

## Done when

The store is live on its canonical URL with env vars set and a redeploy after
the final `NEXT_PUBLIC_APP_URL`. Mark `deploy` `done`.
