"use client";

import { useId, useState, type FormEvent } from "react";
import { ArrowRight } from "lucide-react";
import { subscribeAction } from "@/features/marketing/server/subscribe-actions";
import { cn } from "@/lib/utils";

export const SUBSCRIBE_MESSAGES = {
  subscribed: "Thanks for subscribing.",
  pending: "Almost done: check your inbox to confirm your subscription.",
} as const;

export function NewsletterForm({
  source = "footer",
  buttonLabel = "Subscribe",
  className,
}: {
  source?: string;
  buttonLabel?: string;
  className?: string;
}) {
  const id = useId();
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [message, setMessage] = useState("");

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!email.trim()) return;
    setStatus("loading");
    try {
      const result = await subscribeAction(email, source);
      if (!result.ok) {
        setStatus("error");
        setMessage(result.error);
        return;
      }
      setStatus("success");
      setMessage(SUBSCRIBE_MESSAGES[result.outcome]);
      setEmail("");
    } catch {
      setStatus("error");
      setMessage("Something went wrong. Please try again.");
    }
  }

  const busy = status === "loading" || status === "success";

  return (
    <form onSubmit={handleSubmit} className={cn("w-full", className)} noValidate={false}>
      <label htmlFor={id} className="sr-only">
        Email address
      </label>
      <div className="flex items-center gap-2 rounded-[var(--button-radius,999px)] border border-input bg-background/60 p-1 pl-5 focus-within:border-foreground">
        <input
          id={id}
          type="email"
          required
          autoComplete="email"
          placeholder="Email address"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          disabled={busy}
          className="h-10 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
        />
        <button type="submit" disabled={busy} className="btn btn-primary h-10 shrink-0 px-5 text-sm" aria-label={buttonLabel}>
          {status === "loading" ? "…" : <span className="hidden sm:inline">{buttonLabel}</span>}
          <ArrowRight className="size-4 sm:hidden" />
        </button>
      </div>
      {message && (
        <p role={status === "error" ? "alert" : "status"} className={cn("mt-3 text-sm", status === "error" ? "text-destructive" : "text-muted-foreground")}>
          {message}
        </p>
      )}
    </form>
  );
}
