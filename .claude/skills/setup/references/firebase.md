# Phase: firebase

Covers SETUP.md Phase 3. **This is where the two paths diverge.**

Produces nine required env vars: six `NEXT_PUBLIC_FIREBASE_*` and three
`FIREBASE_ADMIN_*` (see `src/lib/setup/env-schema.mjs`). Write them to
`.env.local` (copy `.env.example` to `.env.local` first if it doesn't exist).

## Step 1: Offer the choice, once

> Firebase is the longest part of setup. I can do the project, web app and
> database with commands, or walk you through the console. A few steps
> (billing, Storage, sign-in settings, the admin key) are console clicks either
> way. You can switch at any point.

Record the answer as `path`. If they have no preference, recommend CLI.

---

## Step 2: CLI path

```bash
firebase login
```

### 2a. Project

Ask for a project ID (lowercase, hyphens, globally unique; suggest one from
their store name), or adopt an existing project they already have.

```bash
firebase projects:create <project-id>
```

On a quota or terms-of-service error, fall back: they create it at
console.firebase.google.com and give you the ID. Store the ID as `projectId`
on the phase in `.store-setup.json` (it isn't a secret).

### 2b. Web app config

```bash
firebase apps:create web store --project <project-id>
firebase apps:sdkconfig web <appId> --project <project-id>
```

Map the printed config:

| Config key | Env variable |
|---|---|
| `apiKey` | `NEXT_PUBLIC_FIREBASE_API_KEY` |
| `authDomain` | `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` |
| `projectId` | `NEXT_PUBLIC_FIREBASE_PROJECT_ID` |
| `storageBucket` | `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET` |
| `messagingSenderId` | `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` |
| `appId` | `NEXT_PUBLIC_FIREBASE_APP_ID` |

If `storageBucket` is empty, set `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET` to
`<project-id>.firebasestorage.app` anyway: `pnpm run doctor` requires it, and
uploads stay off until Storage exists.

### 2c. Firestore

Ask for a region (closest to their customers; it can't be changed later).

```bash
firebase firestore:databases:create "(default)" --location=<region> --project <project-id>
```

If it fails, fall back to the console (Step 3, item 5).

Then continue with Step 4.

---

## Step 3: Console path

Walk the user through SETUP.md Phase 3:

1. Create a project at console.firebase.google.com (Analytics can be off).
2. Project settings -> Your apps -> web icon (`</>`) -> nickname -> Register
   (skip Hosting). They paste the `firebaseConfig` object; map it with the
   table in 2b.
3. (Service account is Step 5, below.)
4. (Blaze + Storage is Step 4, below.)
5. Firestore Database -> Create database -> **production mode** -> region ->
   Enable.

Take pastes one at a time and confirm each value landed.

---

## Step 4: Blaze plan + Cloud Storage (both paths, console)

Image uploads (products, collections, theme images, Content -> Files) go to
Firebase Storage, which needs the **Blaze** (pay as you go) plan. The store
works without it: the sample store uses images shipped in the repo, and the
admin offers "Add from URL" instead of uploads. Ask whether they want uploads
now; if not, skip Storage, note it in the state file, and mention they can do
it later (SETUP.md Phase 3). Either way, `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET`
stays set to `<project-id>.firebasestorage.app`.

If yes:
1. Console -> Upgrade (bottom left) -> Blaze -> link a billing account. Suggest
   a budget alert; small stores stay within the free allowance.
2. Storage -> Get started -> production mode -> same region -> Done.
3. Check `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET` matches the bucket name shown
   (`<project-id>.firebasestorage.app`), without `gs://`.

## Step 5: Service account (both paths, console)

Project settings -> Service accounts -> **Generate new private key**. Ask the
user to open the downloaded JSON and paste it (or give you its path and read
it from disk). Extract:

| JSON key | Env variable |
|---|---|
| `project_id` | `FIREBASE_ADMIN_PROJECT_ID` |
| `client_email` | `FIREBASE_ADMIN_CLIENT_EMAIL` |
| `private_key` | `FIREBASE_ADMIN_PRIVATE_KEY` |

Write the private key **in double quotes with the `\n` escapes kept**, exactly
as it appears in the JSON. Never echo the key into the conversation. Then tell
the user to delete the JSON file; it is a full credential.

## Step 6: Authentication (both paths, console)

Two settings, both required:

1. Authentication -> Get started -> Sign-in method -> **Email/Password** ->
   Enable -> Save.
2. Authentication -> Settings -> **User actions** -> untick **Enable create
   (sign-up)** -> Save.

Explain the second one: the store creates every account on its own server
(owner claim, staff invites, customers), so Firebase's public sign-up endpoint
isn't needed. Leaving it on lets anyone create Firebase accounts outside the
store. Sign-in keeps working.

## Step 7: Deploy the security rules (both paths)

Write `.firebaserc` (gitignored) so later `firebase` commands target this
project, the same file `firebase use --add` creates:

```json
{ "projects": { "default": "<project-id>" } }
```

```bash
firebase deploy --only firestore:rules,storage
```

Leave out `,storage` if they skipped Storage in Step 4 (deploy it later, after
Blaze). On the first Storage deploy the CLI asks to let Storage rules read
Firestore: **accept**. Without it, staff uploads are denied.

Fallback without the CLI: paste `firestore.rules` into Firestore -> Rules ->
Publish, and `storage.rules` into Storage -> Rules -> Publish.

## Done when

Nine Firebase env vars are written (the bucket too, even if Storage was skipped), Email/Password
is on, sign-up is off, Firestore exists and rules are deployed. Mark `firebase`
`done` (note in the state file if Storage was skipped).
