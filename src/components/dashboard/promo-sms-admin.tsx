"use client";

import { useEffect, useState } from "react";
import { MessageSquare, Send } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface SendResult {
  configured: boolean;
  reason?: string;
  sent?: number;
  failed?: number;
  skipped?: number;
  errors?: Array<{ phone: string; reason: string }>;
}

export function PromoSmsAdmin() {
  const { user } = useAuth();
  const [message, setMessage] = useState("");
  const [count, setCount] = useState<number | null>(null);
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<SendResult | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    user
      .getIdToken()
      .then((token) =>
        fetch("/api/send-sms-promo", {
          headers: { Authorization: `Bearer ${token}` },
        }),
      )
      .then((res) => res.json())
      .then((data) => {
        if (cancelled) return;
        setConfigured(Boolean(data.configured));
        setCount(typeof data.count === "number" ? data.count : 0);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [user]);

  async function handleSend() {
    if (!user) return;
    setSending(true);
    setResult(null);
    try {
      const token = await user.getIdToken();
      const res = await fetch("/api/send-sms-promo", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ message: message.trim() }),
      });
      const data: SendResult = await res.json();
      setResult(data);
      if (res.ok && data.configured) {
        const refreshed = await fetch("/api/send-sms-promo", {
          headers: { Authorization: `Bearer ${token}` },
        });
        const rd = await refreshed.json();
        setCount(typeof rd.count === "number" ? rd.count : count);
      }
    } catch (err) {
      setResult({
        configured: false,
        reason: err instanceof Error ? err.message : "Request failed",
      });
    } finally {
      setSending(false);
      setConfirmOpen(false);
    }
  }

  const charCount = message.trim().length;
  const approxSegments = charCount === 0 ? 0 : Math.ceil(charCount / 160);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <MessageSquare className="h-5 w-5" />
          Promo SMS (Twilio)
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="rounded-md bg-muted/40 px-3 py-2 text-xs">
          {loading ? (
            <span className="text-muted-foreground">Checking status…</span>
          ) : configured === false ? (
            <span className="text-muted-foreground">
              Twilio is not configured. Add{" "}
              <code className="font-mono">TWILIO_ACCOUNT_SID</code>,{" "}
              <code className="font-mono">TWILIO_AUTH_TOKEN</code>, and{" "}
              <code className="font-mono">TWILIO_FROM_NUMBER</code> to{" "}
              <code className="font-mono">.env.local</code> to enable sending.
            </span>
          ) : (
            <span>
              Ready to send to{" "}
              <span className="font-semibold">{count ?? 0}</span> opted-in{" "}
              {count === 1 ? "subscriber" : "subscribers"}.
            </span>
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor="sms-message">Message</Label>
          <Textarea
            id="sms-message"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            rows={4}
            maxLength={1600}
            placeholder="Flash sale! 20% off everything today only with code FLASH20. Shop now: yourstore.com/collections/all"
          />
          <p className="text-xs text-muted-foreground">
            {charCount} / 1600 characters ·{" "}
            {approxSegments > 0 && `~${approxSegments} SMS segment${approxSegments === 1 ? "" : "s"} per recipient.`}{" "}
            Include a STOP instruction and your brand name for legal compliance.
          </p>
        </div>

        <div className="flex flex-col gap-3">
          {confirmOpen ? (
            <div className="space-y-2 rounded-md border border-destructive/40 bg-destructive/5 p-3">
              <p className="text-sm font-medium">
                Send this message to {count ?? 0} {count === 1 ? "subscriber" : "subscribers"}?
              </p>
              <p className="text-xs text-muted-foreground">
                This is irreversible. Each recipient will get the SMS within
                a few minutes. Twilio charges per message.
              </p>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="destructive"
                  onClick={handleSend}
                  disabled={sending}
                  className="gap-2"
                >
                  <Send className="h-3 w-3" />
                  {sending ? "Sending…" : "Yes, send now"}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setConfirmOpen(false)}
                  disabled={sending}
                >
                  Cancel
                </Button>
              </div>
            </div>
          ) : (
            <Button
              onClick={() => setConfirmOpen(true)}
              disabled={
                loading ||
                configured === false ||
                !message.trim() ||
                (count ?? 0) === 0
              }
              className="gap-2 self-start"
            >
              <Send className="h-4 w-4" />
              Send to {count ?? 0} {count === 1 ? "subscriber" : "subscribers"}
            </Button>
          )}
        </div>

        {result && (
          <div
            className={`rounded-md px-3 py-2 text-xs ${
              result.configured
                ? "bg-primary/10 text-foreground"
                : "bg-destructive/10 text-destructive"
            }`}
          >
            {result.configured ? (
              <>
                Sent: <span className="font-semibold">{result.sent ?? 0}</span>
                {" · "}Failed:{" "}
                <span className="font-semibold">{result.failed ?? 0}</span>
                {typeof result.skipped === "number" && result.skipped > 0 && (
                  <>
                    {" · "}Skipped (invalid format):{" "}
                    <span className="font-semibold">{result.skipped}</span>
                  </>
                )}
                {result.errors && result.errors.length > 0 && (
                  <details className="mt-2">
                    <summary className="cursor-pointer text-muted-foreground">
                      View errors ({result.errors.length})
                    </summary>
                    <ul className="mt-1 space-y-0.5">
                      {result.errors.map((e, i) => (
                        <li key={i} className="font-mono text-[11px]">
                          {e.phone}: {e.reason}
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </>
            ) : (
              <>Send failed: {result.reason ?? "Unknown error"}</>
            )}
          </div>
        )}

        <p className="text-xs text-muted-foreground">
          <strong>Compliance note:</strong> SMS marketing is heavily regulated
          (TCPA in US, Spam Act in AU, GDPR in EU). Only customers who ticked
          the SMS opt-in on their account are included. Always include your
          brand name and a STOP instruction in every message.
        </p>
      </CardContent>
    </Card>
  );
}
