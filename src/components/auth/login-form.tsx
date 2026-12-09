"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { signInWithEmail, startSession } from "@/lib/firebase/auth";
import { postAuthRedirect } from "@/lib/auth/post-auth-redirect";
import { readStaffClaims } from "@/lib/auth/staff-claims";
import { claimQuery, type OrderClaim } from "@/features/orders/claim";
import { claimOrderAction } from "@/features/orders/server/claim";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";

export function LoginForm({
  defaultEmail = "",
  claim,
}: {
  defaultEmail?: string;
  /** null: opened from an order link that was rejected. */
  claim?: OrderClaim | null;
} = {}) {
  const router = useRouter();
  const [email, setEmail] = useState(defaultEmail);
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const { user } = await signInWithEmail(email, password);
      await startSession(user);
      const { role } = await readStaffClaims(user);
      // The link redirects to the order page, which 404s unless the claim went through.
      const claimed = claim
        ? (await claimOrderAction(claim.orderId, claim.key).catch(() => null))?.ok === true
        : false;

      router.push(claim !== undefined && !claimed ? "/account/orders" : postAuthRedirect(role !== null));
      router.refresh();
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code ?? "";
      const friendlyMessages: Record<string, string> = {
        "auth/invalid-credential": "Invalid email or password. Please try again or create an account.",
        "auth/user-not-found": "No account found with this email. Please sign up first.",
        "auth/wrong-password": "Incorrect password. Please try again.",
        "auth/too-many-requests": "Too many attempts. Please try again later.",
        "auth/user-disabled": "This account has been disabled.",
      };
      setError(friendlyMessages[code] ?? "Failed to sign in. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Log In</CardTitle>
        <CardDescription>
          Enter your email and password to access your account.
        </CardDescription>
      </CardHeader>
      <form onSubmit={handleSubmit}>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              type="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="password">Password</Label>
            <Input
              id="password"
              type="password"
              placeholder="Enter your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>
          {error && (
            <p className="text-sm text-destructive">{error}</p>
          )}
        </CardContent>
        <CardFooter className="flex flex-col gap-4">
          <Button type="submit" className="w-full" disabled={loading}>
            {loading ? "Signing in..." : "Sign In"}
          </Button>
          <p className="text-sm text-muted-foreground text-center">
            Don&apos;t have an account?{" "}
            <Link href={`/signup${claimQuery(claim)}`} className="text-primary underline">
              Sign up
            </Link>
          </p>
        </CardFooter>
      </form>
    </Card>
  );
}
