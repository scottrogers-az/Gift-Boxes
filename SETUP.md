# Your store: setup guide

This guide takes you from getting your own copy of the code to a live store
taking test orders. You set up the code and services once (Phases 1-7), then
build your store in its admin, the same way you would in Shopify (Phase 8).

**Claude Code does most of this for you.** Once you have VS Code, Claude Code
and your own copy of the repo (Phase 1), type `help me set up this project` in
the Claude Code panel. It walks you through Phases 2-7, remembers where you got
to, and hands you over to the admin at the end. The sections below are the same
steps by hand, for when you want the detail or need to troubleshoot.

---

## Contents

- [Phase 1: Tools and repo access](#phase-1-tools-and-repo-access)
- [Phase 2: Env file and secrets](#phase-2-env-file-and-secrets)
- [Phase 3: Firebase](#phase-3-firebase)
- [Phase 4: Email (Resend)](#phase-4-email-resend)
- [Phase 5: Optional services (Twilio, Crisp, Google reviews)](#phase-5-optional-services-twilio-crisp-google-reviews)
- [Phase 6: Run locally and claim your store](#phase-6-run-locally-and-claim-your-store)
- [Phase 7: Deploy to Vercel](#phase-7-deploy-to-vercel) (or [Railway](#deploying-to-railway-instead))
- [Phase 8: Set up your store in the admin](#phase-8-set-up-your-store-in-the-admin)
- [Keeping your store up to date](#keeping-your-store-up-to-date)
- [Troubleshooting](#troubleshooting)

---

## Phase 1: Tools and repo access

*Create your GitHub account, install VS Code + Claude Code, generate your own
copy of the code and open it.*

> **This is a copy, not a fork.** You create a brand-new private repository in
> *your own* GitHub account from the template. It starts as a snapshot of the
> template with its own first commit and no link back, so it's yours to build
> on. (A *fork* stays connected to the original so you can contribute back;
> that's not what you want here.)

<details>
<summary><strong>The precise version, if you're curious</strong></summary>

Creating a repository from a template gives your repo its own brand-new root
commit: a snapshot of the template's files. GitHub doesn't copy the template's
history, so your repo and the template have *unrelated histories*. That is why
a plain `git merge` of a later template version refuses with `fatal: refusing
to merge unrelated histories`, and why [Keeping your store up to
date](#keeping-your-store-up-to-date) compares and copies instead.

</details>

### Step 1: GitHub account and template access

1. Create a free account at [github.com](https://github.com) (your username is
   public; you'll use it below) and verify your email.
2. After purchase, the **thank-you page** asks for your GitHub username and
   sends you an invitation to the template's GitHub organisation. **Accept the
   invitation** (from the GitHub email, or the banner on github.com) before
   continuing. If you skipped it, use the chat on the thank-you page.

### Step 2: VS Code + Claude Code

1. Install **VS Code** from [code.visualstudio.com](https://code.visualstudio.com).
2. Sign in to GitHub inside VS Code: **Accounts** icon (bottom left) ->
   **Sign in with GitHub**.
3. Extensions (`Ctrl+Shift+X`) -> search **Claude Code** -> install the one by
   Anthropic -> sign in when prompted.

### Step 3: Generate your copy and open it

1. In VS Code: **File -> Open Folder** -> create a new empty folder (for
   example `MyStore`) and open it.
2. Open the Claude Code panel and paste this, with your GitHub username:

```
Set me up from the store template.
My GitHub username is <YOUR-GITHUB-USERNAME>.

1. Make sure git and the GitHub CLI (gh) are installed; install whatever's missing.
2. Sign me into GitHub with gh auth login; I'll complete the browser step.
3. Create a NEW PRIVATE repository in my account FROM THE TEMPLATE
   (do NOT fork) and clone it here:
   gh repo create <YOUR-GITHUB-USERNAME>/my-store --template Claude-Code-Pro-Camp/my-store-boilerplate --private --clone
4. Open the cloned my-store folder in VS Code (File -> Open Folder).
5. Then start the project setup ("help me set up this project").
```

When it's done, your repo's `origin` points at **your** GitHub account.
Everything you push goes to your repository, never to the template.

> **Prefer clicking?** On github.com open the template repo -> **Use this
> template** -> **Create a new repository** -> owner = you, **Private** ->
> Create. Then in VS Code: `Ctrl+Shift+P` -> **Git: Clone** -> pick your repo.

> **Windows: open the folder from its real path.** Always open the project
> with **File -> Open Folder** (or from the clone step above), not by typing a
> path. If the folder is opened with different letter case from the real path
> (`c:\users\me\mystore` instead of `C:\Users\Me\MyStore`), pnpm and Next.js
> can load packages twice and fail with confusing errors.

### Step 4: Let Claude Code finish

In the Claude Code panel of your new project, type:

```
help me set up this project
```

(or `/setup`). Claude checks your tools (Git, Node.js 22 or 24, pnpm, Firebase CLI,
GitHub CLI, Vercel CLI), installs dependencies, sets up Firebase with you (by
command line or through the console, your choice, switchable any time), writes
`.env.local`, runs the store locally, deploys it, and hands you over to the
admin's setup guide. Progress is saved in `.store-setup.json` (gitignored,
never holds secrets), so you can stop and resume.

**Doing it by hand?** Install the tools:

| Tool | Windows | macOS |
|---|---|---|
| Git | `winget install Git.Git` | `brew install git` |
| Node.js 24 LTS (22.13+ also works) | `winget install OpenJS.NodeJS.LTS` | LTS installer from [nodejs.org](https://nodejs.org) |
| pnpm | `npm install -g pnpm` | `npm install -g pnpm` |
| Firebase CLI | `npm install -g firebase-tools` | same |
| GitHub CLI | `winget install GitHub.cli` | `brew install gh` |
| Vercel CLI (optional) | `npm install -g vercel` | same |

Reopen the terminal after installing, then run `pnpm install` in the project.

---

## Phase 2: Env file and secrets

All configuration lives in `.env.local` (gitignored; never commit it).

```bash
cp .env.example .env.local
```

`.env.example` lists every variable with a short comment.
`src/lib/setup/env-schema.mjs` is the full catalog, and **`pnpm run doctor`**
checks your `.env.local` against it at any time.

### Cookie secrets

Sign-in sessions are stored in signed cookies. Run this twice and paste one
value into each:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

- `COOKIE_SECRET_CURRENT`
- `COOKIE_SECRET_PREVIOUS` (must differ from the current one)

### App URL

`NEXT_PUBLIC_APP_URL=http://localhost:3000` for now. Phase 7 changes it to
your live domain. No trailing slash.

### Store owner email (recommended)

`BOOTSTRAP_OWNER_EMAIL` = the email you will sign up with first. The first
account created at `/signup` on a fresh store becomes the **owner**. With this
set, only that email can claim the store, so nobody else can grab it between
deploying and signing up. Once the store is claimed it is ignored.

---

## Phase 3: Firebase

Firebase holds your store's accounts (Authentication), data (Firestore) and
uploaded images (Storage).

### Create a project and web app

1. [console.firebase.google.com](https://console.firebase.google.com) -> **Add
   project** (Google Analytics can be off).
2. **Project settings** (gear) -> **Your apps** -> web icon `</>` -> nickname
   -> **Register app** (skip Hosting).
3. Copy the `firebaseConfig` values into `.env.local`:

| Config key | Env variable |
|---|---|
| `apiKey` | `NEXT_PUBLIC_FIREBASE_API_KEY` |
| `authDomain` | `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` |
| `projectId` | `NEXT_PUBLIC_FIREBASE_PROJECT_ID` |
| `storageBucket` | `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET` |
| `messagingSenderId` | `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` |
| `appId` | `NEXT_PUBLIC_FIREBASE_APP_ID` |

If the config has no `storageBucket`, set
`NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=<project-id>.firebasestorage.app` anyway.
`pnpm run doctor` requires it, and uploads simply stay off until Storage exists.

### Blaze plan + Cloud Storage (for image uploads)

Uploading images (products, collections, theme images, Content -> Files) uses
Firebase Storage, which needs the **Blaze** (pay as you go) plan. **The store
works without it**: the sample store's images ship in the repo, and without
Storage the admin offers **Add from URL** instead of uploading. You can do this
later.

1. Console -> **Upgrade** -> **Blaze** -> link a billing account. Set a budget
   alert; small stores normally stay within the free allowance.
2. **Storage** -> **Get started** -> production mode -> pick a location ->
   **Done**.
3. Check `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET` matches the bucket name shown
   (`<project-id>.firebasestorage.app`, without `gs://`).

### Authentication

1. **Authentication** -> **Get started** -> **Sign-in method** ->
   **Email/Password** -> Enable -> Save.
2. **Authentication** -> **Settings** -> **User actions** -> **untick "Enable
   create (sign-up)"** -> Save.

The store creates every account on its own server (owner claim, staff invites,
customer signups), so Firebase's public sign-up isn't needed, and leaving it on
would let anyone create accounts outside your store. Signing in still works.

### Firestore

**Firestore Database** -> **Create database** -> **production mode** -> a
location near your customers (it can't be changed later) -> Enable.

### Service account (Admin SDK)

**Project settings** -> **Service accounts** -> **Generate new private key**.
From the downloaded JSON:

| JSON key | Env variable |
|---|---|
| `project_id` | `FIREBASE_ADMIN_PROJECT_ID` |
| `client_email` | `FIREBASE_ADMIN_CLIENT_EMAIL` |
| `private_key` | `FIREBASE_ADMIN_PRIVATE_KEY` |

Keep the private key **in double quotes with its `\n` escapes**, exactly as in
the JSON:

```
FIREBASE_ADMIN_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\nMIIE...\n-----END PRIVATE KEY-----\n"
```

Then delete the JSON file; it is a full credential.

### Deploy the security rules

The repo ships `firestore.rules` and `storage.rules`. Deploy them:

```bash
firebase login
firebase use --add            # pick your project; writes .firebaserc (gitignored)
firebase deploy --only firestore:rules,storage
```

- On the first Storage deploy the CLI asks to let Storage rules read
  Firestore. **Accept**, or staff uploads are denied.
- No Blaze/Storage yet? Run `firebase deploy --only firestore:rules` now and
  deploy `storage` after upgrading.
- No CLI? Paste `firestore.rules` into **Firestore -> Rules -> Publish** and
  `storage.rules` into **Storage -> Rules -> Publish**.
- Optional housekeeping: in **Firestore -> TTL policies**, add a policy on the
  `rateLimits` collection, field `expireAt`, so old sign-up rate-limit counters
  are deleted automatically.

---

## Phase 4: Email (Resend)

Resend sends your store's emails: order confirmations, shipping and refund
updates, welcome emails and staff invites. Without it the store still works but
sends no email (staff invite links can be copied from the admin instead).

1. Create an account at [resend.com](https://resend.com).
2. **Domains** -> add your domain -> add the DNS records it shows -> wait for
   **Verified**.
3. **API Keys** -> create a key with sending access.
4. In `.env.local`:
   - `RESEND_API_KEY=re_...`
   - `RESEND_FROM_EMAIL="Your Store <hello@yourdomain.com>"` (on the verified
     domain)

No domain yet? `onboarding@resend.dev` works for testing but only delivers to
your Resend account's own email. Email templates are edited in the admin under
**Settings -> Notifications**.

**Campaign reports (optional, after deploying)**: in Resend -> **Webhooks**, add
`https://your-domain.com/api/webhooks/resend` with the events `email.delivered`,
`email.opened`, `email.clicked`, `email.bounced` and `email.complained`, then set
`RESEND_WEBHOOK_SECRET` to its signing secret and redeploy. Campaign reports then
show delivery, open, click, bounce and spam rates, and bounced or complaining
addresses stop getting marketing email. Orders and sales from each email are tracked
without it (a first-party `mc` cookie remembers the last email a shopper clicked, for
7 days, only for shoppers who accept cookies in the consent banner).

---

## Phase 5: Optional services (Twilio, Crisp, Google reviews)

All optional; leave them blank and nothing breaks.

**Twilio (promo SMS)**: Marketing -> Promo SMS texts customers who ticked the
SMS opt-in on their `/account` page.
1. Account at [console.twilio.com](https://console.twilio.com); get an
   SMS-enabled number.
2. `TWILIO_ACCOUNT_SID` (`AC...`), `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER`
   (E.164, e.g. `+14155551234`); all three together.
3. Trial accounts only send to numbers verified in the Twilio console.
4. SMS marketing is regulated (TCPA, Spam Act, GDPR): include your store name
   and STOP instructions.

**Crisp (live chat)**: `NEXT_PUBLIC_CRISP_WEBSITE_ID` from
[app.crisp.chat](https://app.crisp.chat/settings/websites). Blank = no widget.

**Google reviews import**: `GOOGLE_PLACES_API_KEY` (Google Cloud: enable
**Places API (New)**, then create an API key) lets Marketing -> Reviews import
your Google reviews. The import asks for your business's **Place ID** (find it
with Google's Place ID Finder; it starts with `ChIJ`).

**Dropshipping / print on demand (CJ Dropshipping or Printful)**: choose the model in
Admin -> Settings -> Fulfilment and paste the supplier's key there (no env var needed).
Set up QStash (below) so the daily supplier sync runs: it refreshes supplier stock
and costs and picks up any tracking update the supplier failed to deliver.
Connect the supplier from your deployed URL: suppliers can't send tracking
updates to localhost. With Stripe in test mode, CJ orders go to CJ's sandbox and
Printful orders stay unconfirmed drafts, so nothing is charged while you test.

**Email automations**: Marketing -> Automations has a welcome email for new
subscribers and an abandoned checkout reminder. Delayed emails, and every abandoned
checkout reminder, need QStash (below). Abandoned checkout reminders reach signed-in shoppers
only: Stripe does not share the email a guest types at checkout. If you connected Stripe before this feature
existed, reconnect it in Settings -> Payments so Stripe also sends expired checkouts.

**AI images (Higgsfield)**: set `HIGGSFIELD_API_KEY_ID` and `HIGGSFIELD_API_KEY_SECRET`
(from [cloud.higgsfield.ai](https://cloud.higgsfield.ai), API keys) to get **Generate with AI**
in the email editor's image blocks: product scenes from your product photos, banner ideas, or
images from a description. Generations are billed to your Higgsfield account; each shows its
price before it runs, and Settings -> Marketing email has a monthly budget (default $20).
Generated images are saved to Firebase Storage and Content -> Files, so Storage must be set up.
With QStash connected (below) a generation finishes even if you close its dialog; without it,
keep the dialog open until the image appears.

**Email Wizard (OpenRouter)**: set `OPENROUTER_API_KEY` (from [openrouter.ai](https://openrouter.ai),
Keys) to get **Email Wizard** in Marketing -> Campaigns. You pick a goal, tone, products or a
collection and a discount code, and it writes the subject, copy and layout from your store's
products (with `anthropic/claude-opus-5.5` by default; set `OPENROUTER_MODEL` to use another
OpenRouter model), then generates up to two images with Higgsfield if that is set up. The result
is a normal draft you review and edit. Writing usually costs a few cents on your OpenRouter
account and counts toward the same monthly AI budget in Settings -> Marketing email.

**Background jobs (QStash, recommended)**: the store uses no Vercel crons. Upstash
QStash runs its scheduled and queued work: scheduled email campaigns, marketing emails
to more than 500 recipients, delayed automation emails (abandoned checkout, delayed
welcome), review requests, the hourly back-in-stock check, finishing AI images after
their dialog closes, and the daily CJ / Printful supplier sync. Without it those only
run when you press their "send now" buttons, or not at all. Create a
free account at [upstash.com](https://upstash.com), open **QStash**, and set
`QSTASH_TOKEN`, `QSTASH_CURRENT_SIGNING_KEY` and `QSTASH_NEXT_SIGNING_KEY` (leave
`QSTASH_URL` blank unless your account shows a regional URL). After deploying, open
Admin -> Settings -> **Background jobs** and click **Test QStash**: it sends a message
through QStash back to your store and registers the store's schedules. QStash can't
reach localhost, so run the test on your live URL.

**Instance telemetry**: your deployment sends a small heartbeat to the template's
maintainer on boot and once a day (random instance ID, owner email, app version,
hosting platform, product and order counts; never customer, order or payment
details). Set `TELEMETRY=off` to disable it.

---

## Phase 6: Run locally and claim your store

```bash
pnpm run doctor     # the Required groups must have no ✗
pnpm dev
```

Open http://localhost:3000:

1. The storefront shows the **Bottle Store** sample on the Meridian theme.
2. Go to `/signup` and create your account (with `BOOTSTRAP_OWNER_EMAIL` if
   you set it). **The first signup becomes the store owner** and lands in the
   admin at `/admin`. Every later signup is a customer; staff join by invite
   (Settings -> Users and permissions).
3. `/account` loads your details (proves the Firestore rules are deployed).
4. On the empty **Products** page, **Add sample products** installs the sample
   catalogue, or start with your own.

The owner account lives in Firebase, so it carries over when you deploy against
the same project; you won't sign up again on the live site.

**Testing payments locally (optional).** Stripe can't send webhooks to
localhost. To try checkout locally, install the [Stripe
CLI](https://docs.stripe.com/stripe-cli), connect your test key in Settings ->
Payments, then run
`stripe listen --forward-to localhost:3000/api/webhooks/stripe` and paste the
`whsec_...` secret it prints into the **Signing secret** field on that page.
When you deploy, **Disconnect** and connect again on the live site so the store
creates its real webhook. Most people skip this and connect Stripe on the live
site in Phase 8.

---

## Phase 7: Deploy to Vercel

1. Commit and push your repo (`git push`).
2. [vercel.com](https://vercel.com) -> **Add New** -> **Project** -> import your
   store repo. Framework: Next.js (detected).
3. **Environment Variables**: paste the contents of your `.env.local` (Vercel
   splits it into variables), then change:
   - `NEXT_PUBLIC_APP_URL` -> your live URL (for now the `https://...vercel.app`
     address), no trailing slash
   - `FIREBASE_ADMIN_PRIVATE_KEY` -> the key with its `\n` escapes, **without**
     the surrounding double quotes
   - remove `STRIPE_SECRET_KEY` / `STRIPE_WEBHOOK_SECRET` if you set them; a
     deployed store connects Stripe in the admin
4. **Deploy**.

### Your domain

Vercel -> Project -> **Settings** -> **Domains** -> add your domain and follow
the DNS steps. Then set `NEXT_PUBLIC_APP_URL` to your **canonical** domain and
**redeploy** (`NEXT_PUBLIC_*` values are built in, so a change needs a new
deployment: Deployments -> ... -> Redeploy).

> **Get the canonical domain right.** If you add both `yourdomain.com` and
> `www.yourdomain.com`, Vercel redirects one to the other. `NEXT_PUBLIC_APP_URL`
> must be the one that **isn't** redirected. When you connect Stripe, the store
> registers its webhook at `NEXT_PUBLIC_APP_URL/api/webhooks/stripe`, and Stripe
> doesn't follow redirects, so a webhook on the redirecting domain never
> arrives. If you change domains after connecting Stripe, Disconnect and connect
> again in Settings -> Payments so the webhook moves too.

Finally, add your Vercel and custom domains under Firebase -> **Authentication**
-> **Settings** -> **Authorized domains** (email/password sign-in works without
it, but Firebase uses this list for redirect-based sign-in).

### Deploying to Railway instead

Railway's Hobby plan (from $5 a month, usage above its included $5 is billed) runs the
store as a normal Node server. Nothing in the code changes; only these steps differ:

1. Commit and push your repo.
2. [railway.com](https://railway.com) -> **New Project** -> **Deploy from GitHub repo** ->
   pick your store repo. Railway detects Next.js and runs `pnpm build` then `pnpm start`.
3. Service -> **Variables** -> **Raw Editor**: paste the contents of your `.env.local`, then
   check the same values as for Vercel: `FIREBASE_ADMIN_PRIVATE_KEY` with its `\n` escapes and
   no surrounding quotes, and no `STRIPE_SECRET_KEY` / `STRIPE_WEBHOOK_SECRET`.
4. Service -> **Settings** -> **Networking** -> **Generate Domain** (or add your own
   domain there). Set `NEXT_PUBLIC_APP_URL` to that `https://` URL, no trailing slash,
   and redeploy. **It must be set on Railway**: unlike Vercel there is no automatic
   fallback, and email links, QStash and Stripe redirects use it.
5. Add the domain under Firebase -> Authentication -> Settings -> Authorized domains.

Keep the service at **one replica**: cached storefront data lives on the server's disk,
so with several replicas an admin save would only refresh one of them. The free shipping
bar uses your store's own country on Railway (Vercel's visitor-location header isn't
available). The canonical-domain rule above applies the same way.

---

## Phase 8: Set up your store in the admin

Sign in at `https://yourdomain.com/login` and open **Home** in the admin. Its
**setup guide** tracks the tasks below (all except Taxes and Content) and ticks
each off as you finish it.

1. **Name your store**: Settings -> **General**: store name, email and phone,
   business address, currency, time zone, units, order number prefix/suffix.
2. **Add your first product**: **Products** -> Add product, or **Import** a Shopify
   product CSV, or start from the sample products and edit them. Group them in
   **Collections**; stock levels are under **Inventory**.
3. **Customize your online store**: Online Store -> **Themes** -> **Customize**
   opens the theme editor: logo, colours, fonts, homepage sections (add,
   reorder, hide), header and footer, with a live preview. **Save** publishes.
4. **Set up payments**: Settings -> **Payments**.
   1. In the [Stripe Dashboard](https://dashboard.stripe.com) (start in **test
      mode**): **Developers -> API keys -> Create restricted key**.
   2. Give it the permissions listed on the Payments page: **Write** on Checkout
      Sessions, Products, Prices, Coupons, Promotion Codes, Refunds and Webhook
      Endpoints; **Read** on Charges and PaymentIntents (optional: Read on
      **Accounts**, under the Connect section, to show your account name).
   3. Paste the `rk_test_...` key and **Connect**. The store checks the key and
      creates its own webhook endpoint on your Stripe account; the page shows
      **Active** when it's ready.
   4. When you're ready to sell, repeat with a live key (`rk_live_...`).
   5. Optional, **PayPal**: in the [PayPal developer dashboard](https://developer.paypal.com/dashboard/applications)
      create a REST app (Sandbox to test, Live to sell), paste its **Client ID** and **Secret** in the PayPal card
      and **Connect**, then switch on **Offer PayPal at checkout**. The cart then shows **Pay with PayPal** under
      the Stripe button. PayPal needs a deployed https URL for its webhook, a currency it supports, and Stripe
      automatic tax turned off (PayPal can't calculate tax).
5. **Review your shipping rates**: Settings -> **Shipping and delivery**:
   zones by country with flat, free-over or price-based rates.
6. **Taxes**: Settings -> **Taxes and duties**: no tax, or **Stripe Tax** (turn
   on Stripe Tax and add your registrations in Stripe first).
7. **Add store policies**: Settings -> **Policies**: refund, privacy, terms,
   shipping and contact, with starter templates to edit.
8. **Content and navigation** (optional): **Content** -> pages, menus, files.
9. **Place a test order**: with the test key, buy something on your storefront
   with card `4242 4242 4242 4242`, any future date and any CVC. It appears in
   **Orders**, where you can fulfil (with tracking) and refund.
10. **Remove your store password**: Online Store -> **Preferences** -> turn
    password protection off when you're ready to launch.

Also worth a look: **Settings -> Checkout** (customer contact, accounts,
address fields), **Settings -> Notifications** (email templates),
**Settings -> Users and permissions** (invite staff), **Not Plugins** (exit
popup, sales pop, sticky add to cart, review requests, quantity breaks, free
shipping bar, product badges, back-in-stock alerts; review requests go out
automatically once background jobs are set up), **Marketing**
(announcement banner, promo popup, reviews, newsletter, promo SMS) and
**Discounts**.

---

## Keeping your store up to date

*Optional. Pull in new template features and fixes when you want them.*

Your store is a standalone copy, so updates are never automatic or forced. You
pull them in when you choose. It's safe:

- **Your store content is untouched.** Products, orders, customers, theme
  settings, pages and all admin settings live in your Firestore database, not
  in the code, so code updates rarely conflict with your store.
- **Your secrets are untouched.** `.env.local` and `.firebaserc` are gitignored.
- **Your code changes are kept**: you review before anything is merged.

Each template release is a fresh snapshot with unrelated history, so a plain
`git merge` won't work. Compare and bring across the changes instead.

### The easy way: let Claude Code do it

In your project, paste into Claude Code:

```
Update my store to the latest template.

1. Add the template as a remote if it isn't already, then fetch it:
   https://github.com/Claude-Code-Pro-Camp/my-store-boilerplate.git
2. Do this on a NEW branch so I can review before merging.
3. Compare my code against the latest template and bring in new features
   and fixes, but KEEP my own code changes and never touch .env.local
   or .firebaserc.
4. Tell me if .env.example gained new variables I need to add (locally
   and in Vercel), and if firestore.rules or storage.rules changed (so I
   redeploy them).
5. Run pnpm install and pnpm run doctor, then let me test before I merge.
```

### The manual way

```bash
git push origin main                                    # your safety net
git remote add upstream https://github.com/Claude-Code-Pro-Camp/my-store-boilerplate.git
git fetch upstream
git switch -c template-update
git diff --stat HEAD upstream/main                      # what changed
git checkout upstream/main -- src/                      # bring in the code
```

Then re-apply any of your own code changes the update overwrote (check with
`git diff`).

### After any update: the checklist

1. `pnpm install`
2. New env vars? `git diff HEAD upstream/main -- .env.example`, add them to
   `.env.local` and Vercel, then `pnpm run doctor`.
3. Rules changed? `firebase deploy --only firestore:rules,storage`
4. `pnpm dev` and check your store.
5. Merge and push; Vercel redeploys:
   `git switch main && git merge template-update && git push origin main`

---

## Troubleshooting

| Problem | Fix |
|---|---|
| `pnpm` / `next` not recognized, or missing modules | Install pnpm (`npm install -g pnpm`), reopen the terminal, run `pnpm install`. |
| `pnpm install` warns `Unsupported engine`, or fails on version errors | Install Node.js 24 LTS (or 22.13+), reopen the terminal, run `pnpm install` again. |
| Strange module errors, packages loaded twice (Windows) | The folder was opened with different letter case from its real path. Close VS Code and reopen with **File -> Open Folder**. |
| `pnpm run doctor` shows ✗ on the private key | Keep `FIREBASE_ADMIN_PRIVATE_KEY` in double quotes with the `\n` escapes, copied whole from the JSON. In Vercel, paste it without the quotes. |
| Doctor: admin project differs from client project | The web config and service account come from different Firebase projects. Use one project for both. |
| `Expected cookieSignatureKeys to contain at least one signature key` | Set `COOKIE_SECRET_CURRENT` and `COOKIE_SECRET_PREVIOUS` (Phase 2). |
| "Missing or insufficient permissions" on `/account` or in Marketing | Firestore rules aren't deployed: `firebase deploy --only firestore:rules`. |
| Signed in but sent to `/account` instead of `/admin` | The account isn't staff. Only the first signup becomes owner; others need an invite from Settings -> Users and permissions. **Accounts created in the Firebase console are never owner or staff**; create accounts through `/signup`. |
| Signup says "This store hasn't been set up yet" | `BOOTSTRAP_OWNER_EMAIL` is set and a different email tried to claim the store. |
| Image upload says "Upgrade to Blaze to upload images" | Uploads need the Blaze plan and Cloud Storage (Phase 3), plus `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET`. Use **Add from URL** meanwhile. |
| Uploads denied after setting up Storage | Deploy `storage.rules` and accept the prompt letting Storage rules read Firestore: `firebase deploy --only storage`. |
| Settings -> Payments shows **Webhook pending** | Stripe couldn't register the webhook: on localhost (see Phase 6), a key without **Webhook Endpoints: Write**, or an unreachable URL. Fix and reconnect, or add the endpoint in Stripe by hand and paste its signing secret. |
| Paid, but the order only appears after the thank-you page | The webhook isn't reaching the store. Check `NEXT_PUBLIC_APP_URL` is the canonical (non-redirecting) domain, then Disconnect and connect again in Settings -> Payments. |
| Checkout says payments aren't set up | Connect Stripe in Settings -> Payments. |
| Locked out by the password page | Sign in at `/login`: staff always see the store. Turn the password off in Online Store -> Preferences. |
| No emails arrive | Set `RESEND_API_KEY` and `RESEND_FROM_EMAIL` on a verified Resend domain; `onboarding@resend.dev` only delivers to your own Resend email. Check the template is enabled in Settings -> Notifications. |
| Promo SMS button disabled / sends fail | All three Twilio vars must be set; customers must opt in on `/account`; trial accounts only send to verified numbers. |
| Changed `NEXT_PUBLIC_APP_URL` but nothing changed | `NEXT_PUBLIC_*` values are built in: redeploy on Vercel. |
| Port 3000 in use | `pnpm dev -p 3001` |
