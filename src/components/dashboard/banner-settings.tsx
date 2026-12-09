"use client";

import { useEffect, useState } from "react";
import { Megaphone, Save, Timer } from "lucide-react";
import {
  getBannerSettings,
  updateBannerSettings,
} from "@/lib/firestore/settings";
import { formatCountdown } from "@/lib/countdown";
import { revalidateAnnouncementBanner } from "@/features/themes/server/actions";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export function BannerAdmin() {
  const [enabled, setEnabled] = useState(true);
  const [message, setMessage] = useState("");
  const [linkUrl, setLinkUrl] = useState("");
  const [linkLabel, setLinkLabel] = useState("");
  const [countdownEnabled, setCountdownEnabled] = useState(false);
  const [countdownEndsAt, setCountdownEndsAt] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<number | null>(null);

  useEffect(() => {
    getBannerSettings()
      .then((settings) => {
        setEnabled(settings.enabled);
        setMessage(settings.message);
        setLinkUrl(settings.linkUrl);
        setLinkLabel(settings.linkLabel);
        setCountdownEnabled(settings.countdownEnabled);
        setCountdownEndsAt(settings.countdownEndsAt);
      })
      .catch((err) => console.error("Failed to load banner settings:", err))
      .finally(() => setLoading(false));
  }, []);

  async function handleToggle(checked: boolean) {
    setEnabled(checked);
    await updateBannerSettings({ enabled: checked });
    flashSaved();
  }

  async function handleSave() {
    setSaving(true);
    try {
      await updateBannerSettings({
        enabled,
        message: message.trim(),
        linkUrl: linkUrl.trim(),
        linkLabel: linkLabel.trim(),
        countdownEnabled,
        countdownEndsAt: countdownEndsAt.trim(),
      });
      flashSaved();
    } catch (err) {
      console.error("Failed to save banner settings:", err);
    } finally {
      setSaving(false);
    }
  }

  function flashSaved() {
    revalidateAnnouncementBanner().catch(() => {});
    setSavedAt(Date.now());
    setTimeout(() => setSavedAt(null), 2000);
  }

  const previewCountdown =
    countdownEnabled && countdownEndsAt
      ? formatCountdown(new Date(countdownEndsAt).getTime() - Date.now())
      : null;

  if (loading) {
    return <p className="text-muted-foreground">Loading banner settings...</p>;
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Megaphone className="h-5 w-5" />
          Announcement Banner
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-6">
        <div>
          <p className="mb-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">
            Preview
          </p>
          {enabled && message.trim() ? (
            <div className="rounded-md bg-primary px-4 py-2 text-center text-xs font-medium tracking-wide text-primary-foreground sm:text-sm">
              {message}
              {previewCountdown && (
                <>
                  {" | "}
                  <span className="font-mono">{previewCountdown}</span>
                </>
              )}
              {linkUrl.trim() && linkLabel.trim() && (
                <>
                  {" | "}
                  <span className="underline">{linkLabel}</span>
                </>
              )}
            </div>
          ) : (
            <div className="rounded-md border border-dashed px-4 py-2 text-center text-xs text-muted-foreground">
              Banner is hidden.
            </div>
          )}
          {countdownEnabled && countdownEndsAt && !previewCountdown && (
            <p className="mt-2 text-xs text-destructive">
              Countdown end date is in the past — it won&apos;t show on the storefront.
            </p>
          )}
        </div>

        <div className="flex items-center gap-3">
          <Checkbox
            id="banner-enabled"
            checked={enabled}
            onCheckedChange={(checked) => handleToggle(checked === true)}
          />
          <Label htmlFor="banner-enabled" className="text-sm">
            Show banner on storefront
          </Label>
        </div>

        <div className="space-y-2">
          <Label htmlFor="banner-message">Banner message</Label>
          <Input
            id="banner-message"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="FREE SHIPPING ON ORDERS OVER $50"
            maxLength={140}
          />
          <p className="text-xs text-muted-foreground">
            Text shown in the top bar. Keep it short.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label htmlFor="banner-link-label">Link label (optional)</Label>
            <Input
              id="banner-link-label"
              value={linkLabel}
              onChange={(e) => setLinkLabel(e.target.value)}
              placeholder="SHOP NOW"
              maxLength={40}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="banner-link-url">Link URL (optional)</Label>
            <Input
              id="banner-link-url"
              value={linkUrl}
              onChange={(e) => setLinkUrl(e.target.value)}
              placeholder="/products"
            />
          </div>
        </div>

        <div className="space-y-3 border-t pt-4">
          <div className="flex items-center gap-2">
            <Timer className="h-4 w-4 text-muted-foreground" />
            <Label className="text-sm font-semibold">Countdown timer</Label>
          </div>
          <div className="flex items-center gap-3">
            <Checkbox
              id="banner-countdown-enabled"
              checked={countdownEnabled}
              onCheckedChange={(c) => setCountdownEnabled(c === true)}
            />
            <Label htmlFor="banner-countdown-enabled" className="text-sm">
              Show countdown in the banner
            </Label>
          </div>
          <div className="space-y-2">
            <Label htmlFor="banner-countdown-ends">Ends at</Label>
            <Input
              id="banner-countdown-ends"
              type="datetime-local"
              value={countdownEndsAt}
              onChange={(e) => setCountdownEndsAt(e.target.value)}
              disabled={!countdownEnabled}
            />
            <p className="text-xs text-muted-foreground">
              Uses your local timezone. When time runs out the countdown
              disappears but the rest of the banner keeps showing.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <Button onClick={handleSave} size="sm" className="gap-2" disabled={saving}>
            <Save className="h-4 w-4" />
            {saving ? "Saving..." : "Save changes"}
          </Button>
          {savedAt && (
            <span className="text-xs text-muted-foreground">Saved.</span>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
