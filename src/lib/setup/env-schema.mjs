// Env catalog: every environment variable the store reads, grouped, with a
// shape check per value. Single source of truth for `pnpm run doctor` and the
// setup skill. Plain ESM with no dependencies so it runs under bare node.

export const PLACEHOLDER = /^(your|changeme|xxx+|<|paste|todo|example)/i;

export function isPresent(value) {
  return typeof value === "string" && value.trim() !== "" && !PLACEHOLDER.test(value.trim());
}

// Validators return a warning string, or null when the value looks right.
const startsWith = (...prefixes) => (v) =>
  prefixes.some((p) => v.startsWith(p)) ? null : `expected to start with ${prefixes.map((p) => `"${p}"`).join(" or ")}`;
const isUrl = (v) => {
  if (!/^https?:\/\/[^\s/]+/.test(v)) return "should be a full http(s):// URL";
  if (v.endsWith("/")) return "remove the trailing slash";
  return null;
};
const isEmail = (v) => (/^[^@\s<>]+@[^@\s<>]+\.[^@\s<>]+$/.test(v) ? null : "doesn't look like an email address");
const isSender = (v) =>
  /^([^<>]+<)?[^@\s<>]+@[^@\s<>]+\.[^@\s<>]+>?$/.test(v) ? null : 'use "Store Name <hello@yourdomain.com>" or a plain email';
const isE164 = (v) => (/^\+[1-9]\d{6,14}$/.test(v) ? null : "should be E.164, e.g. +14155551234");
const isUuid = (v) => (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v) ? null : "should be a UUID");
const minLength = (n) => (v) => (v.length >= n ? null : `looks short; generate one with randomBytes(32)`);

// tier "required": the store can't run without it. tier "optional": "off" is a fine state.
// Each var: { name, required, hint, check? }. `required` inside an optional group means
// "needed for that feature once any of its vars is set".
// `deep(add, env)` runs cross-field checks (env.has / env.val).
export const GROUPS = [
  {
    id: "app",
    title: "App URL + session cookies",
    tier: "required",
    vars: [
      { name: "NEXT_PUBLIC_APP_URL", required: true, hint: "http://localhost:3000 locally; your canonical https domain in production", check: isUrl },
      { name: "COOKIE_SECRET_CURRENT", required: true, hint: "random 32-byte base64 string", check: minLength(32) },
      { name: "COOKIE_SECRET_PREVIOUS", required: true, hint: "a second, different random string", check: minLength(32) },
    ],
    deep(add, env) {
      if (env.has("COOKIE_SECRET_CURRENT") && env.val("COOKIE_SECRET_CURRENT") === env.val("COOKIE_SECRET_PREVIOUS"))
        add("warn", "COOKIE_SECRET_CURRENT and COOKIE_SECRET_PREVIOUS should differ");
    },
  },
  {
    id: "firebaseClient",
    title: "Firebase client SDK",
    tier: "required",
    vars: [
      { name: "NEXT_PUBLIC_FIREBASE_API_KEY", required: true, hint: "web app config apiKey", check: startsWith("AIza") },
      { name: "NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN", required: true, hint: "<project-id>.firebaseapp.com" },
      { name: "NEXT_PUBLIC_FIREBASE_PROJECT_ID", required: true, hint: "web app config projectId" },
      { name: "NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET", required: true, hint: "<project-id>.firebasestorage.app" },
      { name: "NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID", required: true, hint: "web app config messagingSenderId", check: (v) => (/^\d+$/.test(v) ? null : "expected all digits") },
      { name: "NEXT_PUBLIC_FIREBASE_APP_ID", required: true, hint: "web app config appId", check: startsWith("1:") },
    ],
    deep(add, env) {
      const pid = env.val("NEXT_PUBLIC_FIREBASE_PROJECT_ID");
      const domain = env.val("NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN");
      if (pid && domain && domain !== `${pid}.firebaseapp.com`)
        add("warn", `AUTH_DOMAIN "${domain}" isn't the usual ${pid}.firebaseapp.com`);
      const bucket = env.val("NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET");
      if (bucket && /^gs:\/\/|^https?:\/\//.test(bucket))
        add("warn", "STORAGE_BUCKET should be the bare bucket name, without gs:// or https://");
    },
  },
  {
    id: "firebaseAdmin",
    title: "Firebase Admin SDK",
    tier: "required",
    vars: [
      { name: "FIREBASE_ADMIN_PROJECT_ID", required: true, hint: "service account project_id" },
      { name: "FIREBASE_ADMIN_CLIENT_EMAIL", required: true, hint: "service account client_email", check: isEmail },
      { name: "FIREBASE_ADMIN_PRIVATE_KEY", required: true, hint: 'service account private_key, in double quotes with \\n escapes' },
    ],
    deep(add, env) {
      const key = env.val("FIREBASE_ADMIN_PRIVATE_KEY");
      if (key) {
        if (!key.includes("BEGIN PRIVATE KEY") || !key.includes("END PRIVATE KEY"))
          add("error", "FIREBASE_ADMIN_PRIVATE_KEY is missing the BEGIN/END PRIVATE KEY markers");
        else if (!key.includes("\\n") && !key.includes("\n"))
          add("error", "FIREBASE_ADMIN_PRIVATE_KEY has no line breaks; keep the \\n escapes and wrap it in double quotes");
      }
      const admin = env.val("FIREBASE_ADMIN_PROJECT_ID");
      const client = env.val("NEXT_PUBLIC_FIREBASE_PROJECT_ID");
      if (admin && client && admin !== client)
        add("error", `Admin project "${admin}" differs from client project "${client}"; both must come from the same Firebase project`);
    },
  },
  {
    id: "owner",
    title: "Store owner pin",
    tier: "optional",
    off: "the first /signup claims the store",
    vars: [{ name: "BOOTSTRAP_OWNER_EMAIL", required: true, hint: "the email you will sign up with first", check: isEmail }],
  },
  {
    id: "resend",
    title: "Email (Resend)",
    tier: "optional",
    off: "no order, shipping, refund, welcome or invite emails are sent",
    vars: [
      { name: "RESEND_API_KEY", required: true, hint: "Resend API key", check: startsWith("re_") },
      { name: "RESEND_FROM_EMAIL", required: true, hint: '"Your Store <hello@yourdomain.com>" on a verified domain', check: isSender },
      { name: "RESEND_WEBHOOK_SECRET", required: false, hint: "Resend -> Webhooks signing secret (campaign delivery, opens, clicks, bounces)", check: startsWith("whsec_") },
    ],
    deep(add, env) {
      if (env.has("RESEND_API_KEY") && !env.has("QSTASH_TOKEN"))
        add("info", "without QStash, marketing emails are limited to 500 recipients and can't be scheduled");
    },
  },
  {
    id: "twilio",
    title: "Promo SMS (Twilio)",
    tier: "optional",
    off: "Marketing -> Promo SMS stays disabled",
    vars: [
      { name: "TWILIO_ACCOUNT_SID", required: true, hint: "Account SID", check: startsWith("AC") },
      { name: "TWILIO_AUTH_TOKEN", required: true, hint: "Auth token" },
      { name: "TWILIO_FROM_NUMBER", required: true, hint: "SMS-enabled number in E.164", check: isE164 },
    ],
  },
  {
    id: "crisp",
    title: "Live chat (Crisp)",
    tier: "optional",
    off: "no chat widget",
    vars: [{ name: "NEXT_PUBLIC_CRISP_WEBSITE_ID", required: true, hint: "Crisp website ID", check: isUuid }],
  },
  {
    id: "googleReviews",
    title: "Google reviews import",
    tier: "optional",
    off: "reviews can't be imported from Google",
    vars: [{ name: "GOOGLE_PLACES_API_KEY", required: true, hint: "Google Places API key", check: startsWith("AIza") }],
  },
  {
    id: "qstash",
    title: "Background jobs (QStash) - recommended",
    tier: "optional",
    off: "no scheduled campaigns, marketing emails capped at 500 recipients, no daily CJ / Printful supplier sync",
    vars: [
      { name: "QSTASH_TOKEN", required: true, hint: "Upstash console -> QStash -> QSTASH_TOKEN" },
      { name: "QSTASH_CURRENT_SIGNING_KEY", required: true, hint: "QStash current signing key", check: startsWith("sig_") },
      { name: "QSTASH_NEXT_SIGNING_KEY", required: true, hint: "QStash next signing key", check: startsWith("sig_") },
      { name: "QSTASH_URL", required: false, hint: "only if your Upstash account shows a regional QStash URL", check: isUrl },
    ],
  },
  {
    id: "higgsfield",
    title: "AI images (Higgsfield)",
    tier: "optional",
    off: "no AI image generation in the email editor",
    vars: [
      { name: "HIGGSFIELD_API_KEY_ID", required: true, hint: "cloud.higgsfield.ai -> API keys -> key ID" },
      { name: "HIGGSFIELD_API_KEY_SECRET", required: true, hint: "the matching key secret" },
    ],
  },
  {
    id: "openrouter",
    title: "Email Wizard writing (OpenRouter)",
    tier: "optional",
    off: "no Email Wizard (AI-written campaigns)",
    vars: [
      { name: "OPENROUTER_API_KEY", required: true, hint: "openrouter.ai -> Keys", check: startsWith("sk-or-") },
      { name: "OPENROUTER_MODEL", required: false, hint: "defaults to anthropic/claude-opus-5.5" },
    ],
  },
  {
    id: "telemetry",
    title: "Telemetry opt-out",
    tier: "optional",
    off: "heartbeat on (default); set TELEMETRY=off to opt out",
    vars: [
      { name: "TELEMETRY", required: true, hint: '"off" disables the heartbeat', check: (v) => (["off", "false", "0"].includes(v.trim().toLowerCase()) ? null : 'use "off" to opt out') },
    ],
  },
  {
    id: "telemetryEndpoint",
    title: "Telemetry endpoint override",
    tier: "optional",
    off: "default endpoint",
    vars: [{ name: "MOTHERSHIP_URL", required: true, hint: "heartbeat endpoint override (rarely needed)", check: startsWith("https://") }],
  },
  {
    id: "stripeLocal",
    title: "Stripe env fallback (local testing)",
    tier: "optional",
    off: "connect Stripe in Settings -> Payments instead (recommended)",
    vars: [
      { name: "STRIPE_SECRET_KEY", required: true, hint: "test secret or restricted key", check: startsWith("sk_test_", "rk_test_", "sk_live_", "rk_live_") },
      { name: "STRIPE_WEBHOOK_SECRET", required: true, hint: "whsec_ from `stripe listen`", check: startsWith("whsec_") },
    ],
  },
];

// Set by the hosting platform or Node; never flagged as unknown.
export const PLATFORM_VARS = ["NODE_ENV", "NEXT_RUNTIME", "VERCEL", "VERCEL_ENV", "VERCEL_URL", "VERCEL_PROJECT_PRODUCTION_URL", "NO_COLOR"];

export function evaluateGroup(group, getValue) {
  const val = (k) => (getValue(k) ?? "").trim();
  const has = (k) => isPresent(getValue(k));
  const notes = [];
  const add = (level, msg) => notes.push({ level, msg });

  const required = group.vars.filter((v) => v.required);
  const missing = required.filter((v) => !has(v.name)).map((v) => v.name);
  const anyPresent = group.vars.some((v) => has(v.name));

  for (const v of group.vars) {
    if (v.check && has(v.name)) {
      const warning = v.check(val(v.name));
      if (warning) add("warn", `${v.name}: ${warning}`);
    }
  }
  if (group.deep) group.deep(add, { has, val });

  const hasError = notes.some((n) => n.level === "error");
  const hasWarn = notes.some((n) => n.level === "warn");
  let status;
  if (group.tier === "required") status = missing.length || hasError ? "error" : hasWarn ? "check" : "ok";
  else if (!anyPresent) status = "off";
  else status = missing.length || hasError || hasWarn ? "check" : "ok";

  return { status, notes, missing };
}
