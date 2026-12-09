# Phase: localVerify

Covers SETUP.md Phase 6. Same on both paths.

## Step 1: Preflight

```bash
pnpm run doctor
```

The three **Required** groups (App URL + session cookies, Firebase client SDK,
Firebase Admin SDK) must show ✓ or ⚠, never ✗. Optional groups showing ○ are
fine; say so, or the user will think something is broken.

Common failures:

- **Private key missing markers / no line breaks**: the `\n` escapes were lost.
  Rewrite the value from the service-account JSON, in double quotes.
- **Admin project differs from client project**: the web config and the
  service account came from different Firebase projects.

Don't continue past a ✗. Everything downstream fails more confusingly.

## Step 2: Run it

```bash
pnpm dev
```

Short smoke test (the full list is in SETUP.md Phase 6):

1. `http://localhost:3000` shows the storefront with the sample store
   (Bottle Store) on the Meridian theme.
2. Sign up at `/signup` with `BOOTSTRAP_OWNER_EMAIL` (or any email if it isn't
   set). **The first signup becomes the store owner** and lands on `/admin`
   with the setup guide. Later signups are customers.
3. On the empty `/admin/products` page, "Add sample products" installs the
   sample catalogue. This proves Firestore and the Admin SDK work.
4. `/account` loads the owner's details. This proves the security rules are
   deployed (it reads Firestore from the browser).

If `/account` or a Marketing setting fails with "Missing or insufficient
permissions", the rules aren't deployed (firebase phase, Step 7). If signup
says "This store hasn't been set up yet", an email other than
`BOOTSTRAP_OWNER_EMAIL` was used.

Stripe is **not** connected here. Payments are set up in the admin after
deploy (handoff), because Stripe can't deliver webhooks to localhost. To test
payments locally anyway, see SETUP.md "Testing payments locally".

## Done when

Doctor has no ✗, the storefront loads and the owner account exists. Mark
`localVerify` `done`.
