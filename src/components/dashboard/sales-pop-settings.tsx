"use client";

import { useCallback, useEffect, useState } from "react";
import Image from "next/image";
import { imageProps } from "@/lib/images";
import { DatabaseZap, Eraser, ShoppingBag, Trash2 } from "lucide-react";
import { getSalesPopSettings, updateSalesPopSettings } from "@/lib/firestore/settings";
import {
  clearSeedSalesPopFeedAction,
  deleteSalesPopEntryAction,
  listSalesPopFeedAction,
  seedSalesPopFeedAction,
} from "@/features/orders/server/sales-pop-actions";
import type { SalesPopEntry } from "@/features/orders/sales-pop";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

function timeAgo(iso: string): string {
  const minutes = Math.floor((Date.now() - Date.parse(iso)) / 60000);
  if (!Number.isFinite(minutes) || minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

export function SalesPopAdmin() {
  const [enabled, setEnabled] = useState(true);
  const [displaySeconds, setDisplaySeconds] = useState(3);
  const [delaySeconds, setDelaySeconds] = useState(3);
  const [demoSales, setDemoSales] = useState(false);
  const [entries, setEntries] = useState<SalesPopEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);
  const [clearing, setClearing] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [settings, feed] = await Promise.all([getSalesPopSettings(), listSalesPopFeedAction()]);
      setEnabled(settings.enabled);
      setDisplaySeconds(settings.displaySeconds);
      setDelaySeconds(settings.delaySeconds);
      setDemoSales(settings.demoSales);
      setEntries(feed);
    } catch (err) {
      console.error("Failed to load sales pop settings", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleToggle(checked: boolean) {
    setEnabled(checked);
    await updateSalesPopSettings({ enabled: checked });
  }

  async function handleDemoSales(checked: boolean) {
    setDemoSales(checked);
    await updateSalesPopSettings({ demoSales: checked });
  }

  async function handleDisplaySeconds(value: string) {
    const num = Math.max(1, parseInt(value) || 3);
    setDisplaySeconds(num);
    await updateSalesPopSettings({ displaySeconds: num });
  }

  async function handleDelaySeconds(value: string) {
    const num = Math.max(1, parseInt(value) || 3);
    setDelaySeconds(num);
    await updateSalesPopSettings({ delaySeconds: num });
  }

  async function handleSeed() {
    setSeeding(true);
    await seedSalesPopFeedAction();
    await loadData();
    setSeeding(false);
  }

  async function handleClearSeeds() {
    setClearing(true);
    await clearSeedSalesPopFeedAction();
    await loadData();
    setClearing(false);
  }

  async function handleDelete(id: string) {
    await deleteSalesPopEntryAction(id);
    await loadData();
  }

  if (loading) {
    return <p className="text-muted-foreground">Loading settings...</p>;
  }

  const seedCount = entries.filter((e) => e.source === "seed").length;
  const orderCount = entries.length - seedCount;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <ShoppingBag className="h-5 w-5" />
          Sales Pop Notifications
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="flex items-center gap-3">
          <Checkbox
            id="sales-pop-enabled"
            checked={enabled}
            onCheckedChange={(checked) => handleToggle(checked === true)}
          />
          <Label htmlFor="sales-pop-enabled" className="text-sm">
            Enable sales pop notifications on storefront
          </Label>
        </div>

        <div className="flex items-start gap-3">
          <Checkbox id="sales-pop-demo" checked={demoSales} onCheckedChange={(checked) => handleDemoSales(checked === true)} />
          <div className="space-y-1">
            <Label htmlFor="sales-pop-demo" className="text-sm">
              Show demo sales
            </Label>
            <p className="text-xs text-muted-foreground">
              Adds 5 sales made from your products with sample shoppers and recent times, alongside any real orders. For
              demos and testing; turn it off before you launch.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label htmlFor="display-seconds">Display Time (seconds)</Label>
            <Input
              id="display-seconds"
              type="number"
              min={1}
              max={30}
              value={displaySeconds}
              onChange={(e) => handleDisplaySeconds(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">How long each popup stays visible</p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="delay-seconds">Delay Between (seconds)</Label>
            <Input
              id="delay-seconds"
              type="number"
              min={1}
              max={60}
              value={delaySeconds}
              onChange={(e) => handleDelaySeconds(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">Gap between notifications</p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button onClick={handleSeed} variant="outline" size="sm" className="gap-2" disabled={seeding}>
            <DatabaseZap className="h-4 w-4" />
            {seeding ? "Adding..." : "Add demo entries"}
          </Button>
          {seedCount > 0 && (
            <Button onClick={handleClearSeeds} variant="outline" size="sm" className="gap-2" disabled={clearing}>
              <Eraser className="h-4 w-4" />
              {clearing ? "Clearing..." : `Clear ${seedCount} demo entries`}
            </Button>
          )}
        </div>

        <div>
          <p className="mb-3 text-sm text-muted-foreground">
            {entries.length} entries ({orderCount} from orders, {seedCount} demo). The feed shows a
            first name, last initial, city and product only.
          </p>
          {entries.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No entries yet. Paid orders appear here automatically, or add demo entries to preview the sales pop.
            </p>
          ) : (
            <div className="space-y-2">
              {entries.map((entry) => (
                <div key={entry.id} className="flex items-center gap-3 rounded-lg bg-muted/40 p-3">
                  <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded bg-background">
                    {entry.productImage ? (
                      <Image {...imageProps(entry.productImage)} alt={entry.productTitle} fill className="object-contain p-1" sizes="40px" />
                    ) : (
                      <div className="flex h-full items-center justify-center">
                        <ShoppingBag className="h-4 w-4 text-muted-foreground" />
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">
                      {entry.buyer} &mdash; {entry.productTitle}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {entry.city ? `${entry.city} · ` : ""}
                      {timeAgo(entry.createdAt)} &middot;{" "}
                      <span className="font-mono text-[10px]">{entry.source}</span>
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 shrink-0 text-destructive hover:text-destructive"
                    onClick={() => handleDelete(entry.id)}
                    aria-label="Remove entry"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
