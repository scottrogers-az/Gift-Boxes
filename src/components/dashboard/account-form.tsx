"use client";

import { useEffect, useState } from "react";
import type { User } from "firebase/auth";
import { Save, User as UserIcon, MapPin, Truck } from "lucide-react";
import { getUserDoc, updateUserDoc, createUserDoc } from "@/lib/firestore/users";
import type { Address } from "@/types";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmailMarketingToggle } from "@/features/marketing/components/email-marketing-toggle";

const EMPTY_ADDRESS: Address = {
  line1: "",
  line2: "",
  city: "",
  state: "",
  postcode: "",
  country: "",
};

interface AccountFormProps {
  user: User;
}

export function AccountForm({ user }: AccountFormProps) {
  const [displayName, setDisplayName] = useState("");
  const [phone, setPhone] = useState("");
  const [smsOptIn, setSmsOptIn] = useState(false);
  const [billing, setBilling] = useState<Address>(EMPTY_ADDRESS);
  const [shipping, setShipping] = useState<Address>(EMPTY_ADDRESS);
  const [sameAsBilling, setSameAsBilling] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    getUserDoc(user.uid)
      .then((doc) => {
        if (doc) {
          setDisplayName(doc.displayName ?? "");
          setPhone(doc.phone ?? "");
          setSmsOptIn(doc.smsOptIn ?? false);
          setBilling(doc.billingAddress ?? EMPTY_ADDRESS);
          setShipping(doc.shippingAddress ?? EMPTY_ADDRESS);
          if (
            doc.shippingAddress &&
            doc.billingAddress &&
            addressesEqual(doc.shippingAddress, doc.billingAddress)
          ) {
            setSameAsBilling(true);
          }
        } else {
          setDisplayName(user.displayName ?? user.email?.split("@")[0] ?? "");
        }
      })
      .catch((err) => {
        console.error("Failed to load account:", err);
      })
      .finally(() => setLoading(false));
  }, [user]);

  async function handleSave() {
    setSaving(true);
    setError("");
    try {
      const resolvedShipping = sameAsBilling ? billing : shipping;
      const trimmedPhone = phone.trim() || null;
      const data = {
        email: user.email ?? "",
        displayName: displayName.trim(),
        phone: trimmedPhone,
        smsOptIn: trimmedPhone ? smsOptIn : false,
        billingAddress: isAddressFilled(billing) ? billing : null,
        shippingAddress: isAddressFilled(resolvedShipping) ? resolvedShipping : null,
      };

      const existing = await getUserDoc(user.uid);
      if (existing) {
        await updateUserDoc(user.uid, data);
      } else {
        await createUserDoc(user.uid, data);
      }

      if (sameAsBilling) setShipping(billing);
      setSavedAt(Date.now());
      setTimeout(() => setSavedAt(null), 2500);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save account.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <p className="text-muted-foreground">Loading account...</p>;
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <UserIcon className="h-5 w-5" />
            Your details
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                value={user.email ?? ""}
                readOnly
                disabled
                className="bg-muted"
              />
              <p className="text-xs text-muted-foreground">
                Contact support to change your email.
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="displayName">Full name</Label>
              <Input
                id="displayName"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Your name"
              />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="phone">Phone (optional)</Label>
              <Input
                id="phone"
                type="tel"
                inputMode="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+61 400 000 000"
              />
            </div>
          </div>
          <EmailMarketingToggle />
          {phone.trim() && (
            <div className="flex items-start gap-3 rounded-md bg-muted/40 p-3">
              <Checkbox
                id="sms-opt-in"
                checked={smsOptIn}
                onCheckedChange={(c) => setSmsOptIn(c === true)}
              />
              <Label
                htmlFor="sms-opt-in"
                className="text-sm font-normal leading-snug"
              >
                Send me occasional SMS updates about promotions, new drops, and
                back-in-stock alerts. You can unsubscribe any time by replying
                STOP or unticking this box.
              </Label>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <MapPin className="h-5 w-5" />
            Billing address
          </CardTitle>
        </CardHeader>
        <CardContent>
          <AddressFields
            idPrefix="billing"
            value={billing}
            onChange={setBilling}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Truck className="h-5 w-5" />
            Shipping address
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center gap-3">
            <Checkbox
              id="same-as-billing"
              checked={sameAsBilling}
              onCheckedChange={(checked) => setSameAsBilling(checked === true)}
            />
            <Label htmlFor="same-as-billing" className="text-sm">
              Same as billing address
            </Label>
          </div>
          {!sameAsBilling && (
            <AddressFields
              idPrefix="shipping"
              value={shipping}
              onChange={setShipping}
            />
          )}
        </CardContent>
      </Card>

      <div className="flex items-center gap-3">
        <Button onClick={handleSave} disabled={saving} className="gap-2">
          <Save className="h-4 w-4" />
          {saving ? "Saving..." : "Save changes"}
        </Button>
        {savedAt && (
          <span className="text-sm text-muted-foreground">Saved.</span>
        )}
        {error && <span className="text-sm text-destructive">{error}</span>}
      </div>
    </div>
  );
}

function AddressFields({
  idPrefix,
  value,
  onChange,
}: {
  idPrefix: string;
  value: Address;
  onChange: (next: Address) => void;
}) {
  function update<K extends keyof Address>(key: K, v: Address[K]) {
    onChange({ ...value, [key]: v });
  }

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor={`${idPrefix}-line1`}>Address line 1</Label>
        <Input
          id={`${idPrefix}-line1`}
          value={value.line1}
          onChange={(e) => update("line1", e.target.value)}
          placeholder="123 Main Street"
          autoComplete="address-line1"
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor={`${idPrefix}-line2`}>Address line 2 (optional)</Label>
        <Input
          id={`${idPrefix}-line2`}
          value={value.line2}
          onChange={(e) => update("line2", e.target.value)}
          placeholder="Apartment, suite, etc."
          autoComplete="address-line2"
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor={`${idPrefix}-city`}>City</Label>
          <Input
            id={`${idPrefix}-city`}
            value={value.city}
            onChange={(e) => update("city", e.target.value)}
            autoComplete="address-level2"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor={`${idPrefix}-state`}>State / Region</Label>
          <Input
            id={`${idPrefix}-state`}
            value={value.state}
            onChange={(e) => update("state", e.target.value)}
            autoComplete="address-level1"
          />
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor={`${idPrefix}-postcode`}>Postcode</Label>
          <Input
            id={`${idPrefix}-postcode`}
            value={value.postcode}
            onChange={(e) => update("postcode", e.target.value)}
            autoComplete="postal-code"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor={`${idPrefix}-country`}>Country</Label>
          <Input
            id={`${idPrefix}-country`}
            value={value.country}
            onChange={(e) => update("country", e.target.value)}
            placeholder="Australia"
            autoComplete="country-name"
          />
        </div>
      </div>
    </div>
  );
}

function isAddressFilled(addr: Address): boolean {
  return Boolean(
    addr.line1.trim() ||
      addr.city.trim() ||
      addr.state.trim() ||
      addr.postcode.trim() ||
      addr.country.trim(),
  );
}

function addressesEqual(a: Address, b: Address): boolean {
  return (
    a.line1 === b.line1 &&
    a.line2 === b.line2 &&
    a.city === b.city &&
    a.state === b.state &&
    a.postcode === b.postcode &&
    a.country === b.country
  );
}
