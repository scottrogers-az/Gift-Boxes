import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { isStaffAuthConfigured } from "@/features/staff/server/access";

export const metadata: Metadata = {
  title: "Configure Firebase",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

const REQUIRED_ENV = [
  "NEXT_PUBLIC_FIREBASE_API_KEY",
  "NEXT_PUBLIC_FIREBASE_PROJECT_ID",
  "FIREBASE_ADMIN_PROJECT_ID",
  "FIREBASE_ADMIN_CLIENT_EMAIL",
  "FIREBASE_ADMIN_PRIVATE_KEY",
  "COOKIE_SECRET_CURRENT",
];

export default function AdminSetupPage() {
  if (isStaffAuthConfigured()) redirect("/admin");

  const missing = REQUIRED_ENV.filter((name) => !process.env[name]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-neutral-100 px-4 dark:bg-neutral-950">
      <div className="w-full max-w-lg rounded-xl bg-card p-6 shadow-sm ring-1 ring-black/[0.08] dark:ring-white/10">
        <h1 className="text-lg font-semibold">Configure Firebase to use the admin</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          The store admin needs Firebase Authentication, Firestore and session
          cookies. Add these variables to <code>.env.local</code> (or your
          hosting provider) and restart the server:
        </p>
        <ul className="mt-4 space-y-1 font-mono text-xs">
          {missing.map((name) => (
            <li key={name} className="rounded bg-muted px-2 py-1">
              {name}
            </li>
          ))}
        </ul>
        <p className="mt-4 text-sm text-muted-foreground">
          Once configured, the first account created at <code>/signup</code>{" "}
          becomes the store owner.
        </p>
      </div>
    </div>
  );
}
