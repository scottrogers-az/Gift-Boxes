---
name: setup
description: Guide the owner of this repo through setting up their store (tools, Firebase, secrets and email, running locally, deploying to Vercel or Railway) and hand off to the in-app setup guide, resuming wherever they left off. Use when they ask for help setting up the project, say "help me set up this project", type /setup, or seem new and haven't run the store yet.
---

# Set up this store

This skill takes the repo owner from a fresh copy of the template to a deployed
store they can configure in its admin. It is a **convenience layer over
[SETUP.md](../../../SETUP.md)**, not a replacement: every step has a manual
equivalent there, and the user can switch to doing it by hand at any time.

Two ways through the longer phases:

- **CLI path**: Claude runs `firebase`, `gh` and `vercel` commands.
- **Console path**: Claude walks the user through the web consoles and they
  paste values back. This is exactly SETUP.md.

Both paths end at the same `.env.local` and the same Firebase project, so
switching costs nothing.

> **Entry point.** This skill assumes the repo is already created from the
> template, cloned and open. That bootstrap lives in SETUP.md Phase 1. If the
> folder has no `package.json`, send the user to SETUP.md Phase 1 first.

---

## Step 0: Orient (every new session)

Orient yourself before the first step, so you can explain what each account is for and
which optional services the owner can skip: CLAUDE.md, SETUP.md's overview and phase list,
`src/lib/setup/env-schema.mjs` (which feature each env var group powers, required or optional)
and the admin setup guide's tasks (`getSetupGuide` in `src/features/admin/server/home.ts`),
which is where the owner goes next. Don't read the whole codebase up front; open a feature's
code when the owner asks about it or something doesn't work.

---

## Step 1: Load or create the state file

Read `.store-setup.json` at the repo root. It is gitignored, so it never
reaches GitHub. If it does not exist, create it:

```json
{
  "version": 1,
  "startedAt": "<ISO timestamp>",
  "path": null,
  "phases": {
    "prereqs":     { "status": "pending" },
    "firebase":    { "status": "pending" },
    "secrets":     { "status": "pending" },
    "localVerify": { "status": "pending" },
    "deploy":      { "status": "pending" },
    "handoff":     { "status": "pending" }
  }
}
```

Rules for this file:

- `status` is one of `pending`, `in-progress`, `done`, `skipped`, `blocked`.
- `path` is `"cli"`, `"console"` or `null` until the user chooses in the
  Firebase phase.
- **Never write a secret, key, token or password into it.** It records progress
  only. Values belong in `.env.local` (and later in Vercel).
- On `blocked`, add a short `reason`. On `done`, add `at` with the timestamp.
  Non-secret facts later phases need (Firebase project ID, live URL) may be
  stored as `projectId` / `url` on the phase.
- Write the file after every phase transition so a session that stops
  abruptly can resume.

## Step 2: Route to the right phase

1. Find the first phase that is not `done` or `skipped`, in the order above.
2. If it is not `prereqs`, this is a resume: say in one line what is finished
   and what is next, then continue. Don't redo finished work or re-ask answered
   questions.
3. If a phase is `blocked`, surface its `reason` first and offer to retry or
   skip it.
4. Run the phase, update the state file, continue to the next.

Don't narrate the bookkeeping. The user wants a store, not a tour of the state
machine.

## Step 3: Honour path switching at any moment

If the user says anything meaning "do it the manual way" or "just run the
commands", update `path`, continue from the current sub-step (never restart the
phase) and confirm in one short line.

## Step 4: Fall back rather than dead-end

When a command fails: say what failed in one plain sentence, fall back to the
SETUP.md instructions for that one value, ask the user to paste it, and carry
on. Never retry the same failing command more than twice. Never leave the user
at a raw error with no next action.

---

## Phases

Read only the reference file for the phase you are running.

| Phase | Covers | Read |
|---|---|---|
| `prereqs` | git, Node, pnpm, Firebase CLI, gh, Vercel CLI; `pnpm install` | [references/prereqs.md](references/prereqs.md) |
| `firebase` | project, Blaze + Cloud Storage, Auth (and sign-up off), Firestore, web config, service account, rules deploy | [references/firebase.md](references/firebase.md) |
| `secrets` | cookie secrets, `NEXT_PUBLIC_APP_URL`, `BOOTSTRAP_OWNER_EMAIL`, Resend, QStash (recommended), optional Twilio/Crisp | [references/secrets-and-email.md](references/secrets-and-email.md) |
| `localVerify` | `pnpm run doctor`, `pnpm dev`, first `/signup` becomes owner, storefront loads | [references/local.md](references/local.md) |
| `deploy` | Vercel (default) or Railway import, env vars, canonical domain, redeploy | [references/deploy.md](references/deploy.md) |
| `handoff` | the in-app setup guide on `/admin` | [references/handoff.md](references/handoff.md) |

There is no branding phase: the store name, logo, colours and content are all
set in the admin, not in code.

If a reference file is missing, use the matching SETUP.md section. SETUP.md is
the source of truth for every phase.

## Env var rule (every phase)

`src/lib/setup/env-schema.mjs` is the single list of environment variables:
group, required or optional, and what a valid value looks like. It feeds
`pnpm run doctor`. **Read it; never hardcode a list of variable names.** A
variable that isn't in it is not one this store reads. Stripe is never an env
var for a deployed store: it is connected in the admin.
