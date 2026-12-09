"use client";

import { useEffect, useState } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import type { MarketingConsentState } from "@/features/customers/types";
import { getMyEmailMarketingAction, setMyEmailMarketingAction } from "@/features/marketing/server/subscribe-actions";

/**
 * Saves straight away (separately from the account form's Save button). Unverified accounts
 * only see an opt-in: their current preference isn't shown and opting out goes through the
 * unsubscribe link in any marketing email.
 */
export function EmailMarketingToggle() {
  const [loaded, setLoaded] = useState(false);
  const [state, setState] = useState<MarketingConsentState | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getMyEmailMarketingAction().then((res) => {
      if (res.ok) {
        setState(res.state);
        setLoaded(true);
      }
    });
  }, []);

  if (!loaded) return null;

  async function change(checked: boolean) {
    setSaving(true);
    setError(null);
    const res = await setMyEmailMarketingAction(checked);
    setSaving(false);
    if (res.ok) setState(res.state);
    else setError(res.error);
  }

  return (
    <div className="space-y-1 rounded-md bg-muted/40 p-3">
      <div className="flex items-start gap-3">
        <Checkbox
          id="email-opt-in"
          checked={state === "subscribed" || state === "pending"}
          disabled={saving}
          onCheckedChange={(c) => change(c === true)}
        />
        <Label htmlFor="email-opt-in" className="text-sm font-normal leading-snug">
          Email me with news and offers. You can unsubscribe at any time.
        </Label>
      </div>
      {state === "pending" && <p className="pl-7 text-xs text-muted-foreground">Check your inbox to confirm your subscription.</p>}
      {error && <p className="pl-7 text-xs text-destructive">{error}</p>}
    </div>
  );
}
