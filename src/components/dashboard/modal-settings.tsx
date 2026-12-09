"use client";

import { useEffect, useState } from "react";
import { LogOut, Save, Sparkles } from "lucide-react";
import {
  getModalSettings,
  updateModalSettings,
  type ModalSettings,
} from "@/lib/firestore/settings";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

type ExitKey = "exitEnabled" | "exitMode" | "exitDiscountCode" | "exitHeadline" | "exitMessage" | "exitCtaLabel" | "exitCtaUrl";
type SaleKey =
  | "saleEnabled"
  | "saleHeadline"
  | "saleMessage"
  | "saleCtaLabel"
  | "saleCtaUrl"
  | "saleDelaySeconds"
  | "saleImage";

const EXIT_KEYS: ExitKey[] = ["exitEnabled", "exitMode", "exitDiscountCode", "exitHeadline", "exitMessage", "exitCtaLabel", "exitCtaUrl"];
const SALE_KEYS: SaleKey[] = [
  "saleEnabled",
  "saleHeadline",
  "saleMessage",
  "saleCtaLabel",
  "saleCtaUrl",
  "saleDelaySeconds",
  "saleImage",
];

// Both popups share settings/modals; each editor saves only its own fields (merge write).
function useModalSettings(keys: (keyof ModalSettings)[]) {
  const [settings, setSettings] = useState<ModalSettings | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    getModalSettings()
      .then(setSettings)
      .catch((err) => console.error("Failed to load popup settings:", err));
  }, []);

  function update<K extends keyof ModalSettings>(key: K, value: ModalSettings[K]) {
    setSettings((prev) => (prev ? { ...prev, [key]: value } : prev));
  }

  async function save() {
    if (!settings) return;
    setSaving(true);
    try {
      await updateModalSettings(Object.fromEntries(keys.map((k) => [k, settings[k]])));
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (err) {
      console.error("Failed to save popup settings:", err);
    } finally {
      setSaving(false);
    }
  }

  return { settings, update, save, saving, saved };
}

function SaveRow({ onSave, saving, saved, label }: { onSave: () => void; saving: boolean; saved: boolean; label: string }) {
  return (
    <div className="flex items-center gap-3">
      <Button onClick={onSave} disabled={saving} className="gap-2">
        <Save className="h-4 w-4" />
        {saving ? "Saving..." : label}
      </Button>
      {saved && <span className="text-sm text-muted-foreground">Saved.</span>}
    </div>
  );
}

export function ExitPopupAdmin() {
  const { settings, update, save, saving, saved } = useModalSettings(EXIT_KEYS);
  if (!settings) return <p className="text-muted-foreground">Loading exit popup settings...</p>;

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <LogOut className="h-5 w-5" />
            Exit-intent popup
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center gap-3">
            <Checkbox
              id="exit-enabled"
              checked={settings.exitEnabled}
              onCheckedChange={(c) => update("exitEnabled", c === true)}
            />
            <Label htmlFor="exit-enabled" className="text-sm">
              Show popup when visitor&apos;s mouse leaves the top of the page
            </Label>
          </div>
          <div className="space-y-2">
            <Label htmlFor="exit-headline">Headline</Label>
            <Input
              id="exit-headline"
              value={settings.exitHeadline}
              onChange={(e) => update("exitHeadline", e.target.value)}
              maxLength={80}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="exit-message">Message</Label>
            <Textarea
              id="exit-message"
              value={settings.exitMessage}
              onChange={(e) => update("exitMessage", e.target.value)}
              rows={2}
              maxLength={200}
            />
          </div>
          <div className="space-y-2">
            <Label>Popup type</Label>
            <div className="flex flex-wrap gap-4 text-sm">
              {(
                [
                  ["link", "Button that links to a page"],
                  ["signup", "Email sign-up (adds them to your subscribers)"],
                ] as const
              ).map(([mode, label]) => (
                <label key={mode} className="flex items-center gap-2">
                  <input
                    type="radio"
                    name="exit-mode"
                    checked={settings.exitMode === mode}
                    onChange={() => update("exitMode", mode)}
                  />
                  {label}
                </label>
              ))}
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="exit-cta-label">{settings.exitMode === "signup" ? "Button label" : "CTA label"}</Label>
              <Input
                id="exit-cta-label"
                value={settings.exitCtaLabel}
                onChange={(e) => update("exitCtaLabel", e.target.value)}
                placeholder={settings.exitMode === "signup" ? "Subscribe" : "Claim my discount"}
                maxLength={40}
              />
            </div>
            {settings.exitMode === "signup" ? (
              <div className="space-y-2">
                <Label htmlFor="exit-discount">Discount code shown after signing up (optional)</Label>
                <Input
                  id="exit-discount"
                  value={settings.exitDiscountCode}
                  onChange={(e) => update("exitDiscountCode", e.target.value.toUpperCase())}
                  placeholder="WELCOME10"
                  maxLength={40}
                />
              </div>
            ) : (
              <div className="space-y-2">
                <Label htmlFor="exit-cta-url">CTA URL</Label>
                <Input
                  id="exit-cta-url"
                  value={settings.exitCtaUrl}
                  onChange={(e) => update("exitCtaUrl", e.target.value)}
                  placeholder="/products"
                />
              </div>
            )}
          </div>
          {settings.exitMode === "signup" && settings.exitDiscountCode && (
            <p className="text-xs text-muted-foreground">
              Create the code in Discounts first. Shoppers see it with a link that applies it at checkout.
            </p>
          )}
          <p className="text-xs text-muted-foreground">
            Shows once per visitor (stored in localStorage). Only triggers on
            desktop when the cursor leaves the top edge of the viewport.
          </p>
        </CardContent>
      </Card>
      <SaveRow onSave={save} saving={saving} saved={saved} label="Save exit popup" />
    </div>
  );
}

export function SalePopupAdmin() {
  const { settings, update, save, saving, saved } = useModalSettings(SALE_KEYS);
  if (!settings) return <p className="text-muted-foreground">Loading popup settings...</p>;

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Sparkles className="h-5 w-5" />
            Sale / Promo Modal
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center gap-3">
            <Checkbox
              id="sale-enabled"
              checked={settings.saleEnabled}
              onCheckedChange={(c) => update("saleEnabled", c === true)}
            />
            <Label htmlFor="sale-enabled" className="text-sm">
              Show promo modal after a delay on landing
            </Label>
          </div>
          <div className="space-y-2">
            <Label htmlFor="sale-headline">Headline</Label>
            <Input
              id="sale-headline"
              value={settings.saleHeadline}
              onChange={(e) => update("saleHeadline", e.target.value)}
              maxLength={80}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="sale-message">Message</Label>
            <Textarea
              id="sale-message"
              value={settings.saleMessage}
              onChange={(e) => update("saleMessage", e.target.value)}
              rows={2}
              maxLength={200}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="sale-cta-label">CTA label</Label>
              <Input
                id="sale-cta-label"
                value={settings.saleCtaLabel}
                onChange={(e) => update("saleCtaLabel", e.target.value)}
                maxLength={40}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="sale-cta-url">CTA URL</Label>
              <Input
                id="sale-cta-url"
                value={settings.saleCtaUrl}
                onChange={(e) => update("saleCtaUrl", e.target.value)}
                placeholder="/products"
              />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="sale-delay">Delay before showing (seconds)</Label>
              <Input
                id="sale-delay"
                type="number"
                min={0}
                max={120}
                value={settings.saleDelaySeconds}
                onChange={(e) =>
                  update(
                    "saleDelaySeconds",
                    Math.max(0, parseInt(e.target.value, 10) || 0),
                  )
                }
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="sale-image">Image URL (optional)</Label>
              <Input
                id="sale-image"
                value={settings.saleImage}
                onChange={(e) => update("saleImage", e.target.value)}
                placeholder="/sample/lifestyle/picnic.webp"
              />
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            Shows once per visitor per campaign update. Clear localStorage to
            preview again.
          </p>
        </CardContent>
      </Card>
      <SaveRow onSave={save} saving={saving} saved={saved} label="Save promo popup" />
    </div>
  );
}
