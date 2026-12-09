# Phase: prereqs

Covers SETUP.md Phase 1 (tools). Same on both paths; don't ask about paths here.

## Step 1: Check what's installed

Run these and show one short table of present vs missing before installing
anything:

| Tool | Check | Needed for |
|---|---|---|
| git | `git --version` | version control |
| Node | `node --version` | **24 LTS, or 22.13+** (`package.json` engines: `>=22.13 <26`; pnpm 11 needs Node 22) |
| pnpm | `pnpm --version` | package manager |
| Firebase CLI | `firebase --version` | Firebase project + rules deploy |
| GitHub CLI | `gh --version` | already used to create the repo; `gh auth status` |
| Vercel CLI | `vercel --version` | deploy (optional: the Vercel dashboard works too; not needed for Railway) |

Optional, mention once: `stripe --version` (only for testing payments on
localhost with `stripe listen`).

## Step 2: Install what's missing

| Tool | Windows | macOS |
|---|---|---|
| git | `winget install Git.Git` | `brew install git` |
| Node | `winget install OpenJS.NodeJS.LTS` | LTS installer from nodejs.org |
| pnpm | `npm install -g pnpm` | `npm install -g pnpm` |
| Firebase CLI | `npm install -g firebase-tools` | same |
| GitHub CLI | `winget install GitHub.cli` | `brew install gh` |
| Vercel CLI | `npm install -g vercel` | same |

After installing anything the terminal must be reopened so PATH updates. Say
so, wait, then re-run the version checks. Don't assume an install worked.

## Step 3: Check the folder path (Windows)

Run `pwd` (or `Get-Location`). On Windows, if the drive letter or folder names
differ in letter case from the real path (for example the folder was opened as
`c:\users\...` instead of `C:\Users\...`), pnpm and Next.js can load modules
twice and fail with confusing errors. If in doubt, ask the user to close VS
Code and reopen the folder with **File -> Open Folder** (not a typed path).

## Step 4: Install dependencies

```bash
pnpm install
```

Confirm `node_modules` exists. If it fails, check `node --version` first (below
22 is the usual cause; outside 22.13-25 pnpm also warns `Unsupported engine`), then a corporate proxy.

## Done when

All required tools report a version and `pnpm install` completed. Mark
`prereqs` `done`. If the user declines a required install, mark `blocked` with
the tool as `reason` and explain what won't work.
