// `pnpm run doctor`: checks .env.local against src/lib/setup/env-schema.mjs.
// Exits 1 when anything required is missing or malformed.
//   --prod   read process.env (Vercel/CI) instead of .env.local

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { GROUPS, PLATFORM_VARS, evaluateGroup } from "../src/lib/setup/env-schema.mjs";

const PROD = process.argv.includes("--prod");
const NO_COLOR = process.env.NO_COLOR || !process.stdout.isTTY;
const paint = (code) => (s) => (NO_COLOR ? s : `\x1b[${code}m${s}\x1b[0m`);
const c = { red: paint(31), green: paint(32), yellow: paint(33), cyan: paint(36), dim: paint(2), bold: paint(1) };
const GLYPH = { ok: c.green("✓"), check: c.yellow("⚠"), off: c.dim("○"), error: c.red("✗") };

async function loadGroups() {
  return GROUPS;
}

function closingQuote(s, q) {
  for (let i = 0; i < s.length; i++) {
    if (s[i] === "\\") i++;
    else if (s[i] === q) return i;
  }
  return -1;
}

// Handles comments, `export ` prefixes, quotes and quoted values spanning lines.
function parseEnvFile(text) {
  const env = {};
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; ) {
    const raw = lines[i++].trim();
    if (!raw || raw.startsWith("#")) continue;
    const line = raw.startsWith("export ") ? raw.slice(7) : raw;
    const eq = line.indexOf("=");
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    const q = value[0];
    if (q === '"' || q === "'") {
      value = value.slice(1);
      const end = closingQuote(value, q);
      if (end !== -1) value = value.slice(0, end);
      else {
        const parts = [value];
        while (i < lines.length) {
          const next = lines[i++];
          const close = closingQuote(next, q);
          if (close !== -1) {
            parts.push(next.slice(0, close));
            break;
          }
          parts.push(next);
        }
        value = parts.join("\n");
      }
    } else {
      const hash = value.indexOf(" #");
      if (hash !== -1) value = value.slice(0, hash).trim();
    }
    env[key] = value;
  }
  return env;
}

let fileEnv = {};
let source = "process.env (--prod)";
if (PROD) {
  fileEnv = { ...process.env };
} else {
  try {
    fileEnv = parseEnvFile(readFileSync(resolve(process.cwd(), ".env.local"), "utf8"));
    source = ".env.local";
  } catch {
    console.log(`\n${GLYPH.error} No ${c.bold(".env.local")} in this folder. Copy the template first:  cp .env.example .env.local\n`);
    process.exit(1);
  }
}

const getValue = (k) => (fileEnv[k] !== undefined ? fileEnv[k] : process.env[k]);
const groups = await loadGroups();

let errors = 0;
let checks = 0;
let featuresOn = 0;

function report(group, result) {
  const tail = result.status === "off" ? c.dim(`- off: ${group.off}`) : "";
  console.log(`  ${GLYPH[result.status]} ${group.title}  ${tail}`);
  if (result.status !== "off" && result.missing.length)
    console.log(`      ${c.dim("-> missing: " + result.missing.join(", "))}`);
  for (const note of result.notes) console.log(`      ${c.dim("-> " + note.msg)}`);
}

console.log(`\n${c.bold("Store preflight")} ${c.dim(`- ${source}`)}`);

console.log(`\n${c.bold("Required")}`);
for (const group of groups.filter((g) => g.tier === "required")) {
  const result = evaluateGroup(group, getValue);
  if (result.status === "error") errors++;
  if (result.status === "check") checks++;
  report(group, result);
}

console.log(`\n${c.bold("Optional")} ${c.dim("(○ off is fine; turn on when you need it)")}`);
for (const group of groups.filter((g) => g.tier === "optional")) {
  const result = evaluateGroup(group, getValue);
  if (result.status === "check") checks++;
  if (result.status === "ok") featuresOn++;
  report(group, result);
}

if (!PROD) {
  const known = new Set([...groups.flatMap((g) => g.vars.map((v) => v.name)), ...PLATFORM_VARS]);
  const unknown = Object.keys(fileEnv).filter((k) => !known.has(k));
  if (unknown.length) {
    console.log(`\n${c.bold("Unrecognized keys")} ${c.dim("(typo, or your own additions)")}`);
    for (const k of unknown) console.log(`  ${c.cyan("?")} ${k}`);
  }
}

const summary = [errors ? c.red(`${errors} error(s)`) : c.green("0 errors")];
if (checks) summary.push(c.yellow(`${checks} to check`));
summary.push(c.dim(`${featuresOn} optional feature(s) on`));
console.log(`\n  ${summary.join(c.dim(" · "))}`);

if (errors) {
  console.log(c.red("\n  Fix the ✗ items above before starting the store.\n"));
  process.exit(1);
}
console.log(c.dim("\n  No blockers.\n"));
