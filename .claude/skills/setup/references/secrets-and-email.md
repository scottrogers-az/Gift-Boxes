# Phase: secrets

Covers SETUP.md Phase 2 (env file and secrets), Phase 4 (Resend) and Phase 5
(optional services). Same on both paths.

Every value goes in `.env.local`. Never write any of them to `.store-setup.json`.

## Step 1: `.env.local` exists

If missing, copy `.env.example` to `.env.local`. `.gitignore` covers every
`.env*` file except `.env.example`.

## Step 2: Cookie secrets

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

Run it twice and write one value each to `COOKIE_SECRET_CURRENT` and
`COOKIE_SECRET_PREVIOUS`. They must differ (`pnpm run doctor` warns if not).

## Step 3: App URL and owner email

| Env variable | Value |
|---|---|
| `NEXT_PUBLIC_APP_URL` | `http://localhost:3000` for now; the deploy phase changes it. No trailing slash. |
| `BOOTSTRAP_OWNER_EMAIL` | Recommended: the email **they** will sign up with first. |

Explain `BOOTSTRAP_OWNER_EMAIL`: the first `/signup` on a fresh store becomes
the **owner**. With this set, only that email can claim it, so nobody else can
grab the store in the minutes between deploying and signing up. Once the store
is claimed it is ignored.

## Step 4: Resend (recommended)

Without Resend the store works but sends no email: no order confirmations,
shipping or refund emails, welcome emails or staff invites (invite links can
still be copied from Settings -> Users and permissions).

1. Account at resend.com -> Domains -> add their domain and add the DNS records
   it shows; wait for **Verified**.
2. API Keys -> Create (sending access) -> `RESEND_API_KEY` (starts `re_`).
3. `RESEND_FROM_EMAIL` = `"Store Name <hello@theirdomain.com>"` on the verified
   domain.
4. After deploying (it needs the public URL): Resend -> Webhooks -> add
   `https://<their-domain>/api/webhooks/resend` with the events email.delivered,
   email.opened, email.clicked, email.bounced and email.complained, and set
   `RESEND_WEBHOOK_SECRET` to its signing secret. It powers campaign reports and
   suppresses bounced or complaining addresses. Optional; the deploy phase offers it (deploy.md Step 4b).

No domain yet? `onboarding@resend.dev` works for testing but only delivers to
the Resend account's own email. Offer to skip and come back later.

## Step 5: QStash background jobs (recommended)

The store has no Vercel crons: Upstash QStash runs its scheduled and queued work.
Without it the store works, but email campaigns can't be scheduled, marketing
emails stop at 500 recipients, and the daily CJ / Printful supplier sync
doesn't run.

1. Free account at upstash.com -> **QStash**.
2. From the QStash page copy `QSTASH_TOKEN`, `QSTASH_CURRENT_SIGNING_KEY` and
   `QSTASH_NEXT_SIGNING_KEY` (the keys start with `sig_`) into `.env.local`.
3. Leave `QSTASH_URL` blank unless their account shows a regional URL.

QStash can't reach localhost, so the connection is tested after deploying: the
deploy phase adds these to Vercel too, and the handoff points them to
**Settings -> Background jobs -> Test QStash**, which also registers the
schedules. Offer to skip and come back later.

## Step 6: Optional services

Ask once which, if any, they want now. All are fine to leave off.

| Service | Env vars | Used for |
|---|---|---|
| Twilio | `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER` (E.164) | Marketing -> Promo SMS to customers who opted in |
| Crisp | `NEXT_PUBLIC_CRISP_WEBSITE_ID` | live chat widget on the storefront |
| Higgsfield | `HIGGSFIELD_API_KEY_ID`, `HIGGSFIELD_API_KEY_SECRET` (cloud.higgsfield.ai -> API keys; needs Firebase Storage) | "Generate with AI" in the email editor's image blocks, billed to their own Higgsfield account and capped by the monthly budget in Settings -> Marketing email |
| OpenRouter | `OPENROUTER_API_KEY` (openrouter.ai -> Keys), optional `OPENROUTER_MODEL` (default `anthropic/claude-opus-5.5`) | the Email Wizard in Marketing -> Campaigns, which writes a whole campaign from the store's products; billed to their own OpenRouter account and counted toward the same monthly AI budget. Images also need Higgsfield |
| Google Places | `GOOGLE_PLACES_API_KEY` (Google Cloud: enable **Places API (New)**, create a key) | importing Google reviews in Marketing -> Reviews; the import asks for the business's Place ID (`ChIJ...`) |

Twilio trial accounts only send to verified numbers.

Tell them once that the store sends a small heartbeat to the template's maintainer
(instance ID, owner email, version, platform, product and order counts) and that
`TELEMETRY=off` disables it; set it only if they ask.

## Done when

Cookie secrets and app URL are set, owner email decided, Resend set or
consciously skipped. Mark `secrets` `done`.
