"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { CUSTOMER_CSV_TEMPLATE, parseShopifyCustomerCsv, type ParsedCustomerCsv } from "@/features/customers/csv";
import { importCustomersAction } from "@/features/customers/server/import-actions";

const MAX_FILE_BYTES = 10 * 1024 * 1024;
const CHUNK = 100;

interface Outcome {
  created: number;
  updated: number;
  subscribed: number;
  skipped: number;
  error: string | null;
}

export function ImportCustomersButton() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [parsed, setParsed] = useState<ParsedCustomerCsv | null>(null);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const [outcome, setOutcome] = useState<Outcome | null>(null);

  function reset() {
    setParsed(null);
    setConsent(false);
    setProgress(0);
    setError("");
    setOutcome(null);
  }

  async function handleFile(file: File | undefined) {
    reset();
    if (!file) return;
    if (file.size > MAX_FILE_BYTES) {
      setError("That file is larger than 10 MB. Split it into smaller files.");
      return;
    }
    try {
      setParsed(parseShopifyCustomerCsv(await file.text()));
    } catch {
      setError("Couldn't read that file. Make sure it's a CSV.");
    }
  }

  async function runImport() {
    if (!parsed) return;
    setBusy(true);
    const total: Outcome = { created: 0, updated: 0, subscribed: 0, skipped: parsed.invalid, error: null };
    for (let i = 0; i < parsed.rows.length; i += CHUNK) {
      const res = await importCustomersAction(parsed.rows.slice(i, i + CHUNK), consent);
      if (!res.ok) {
        total.error = res.error;
        break;
      }
      total.created += res.created;
      total.updated += res.updated;
      total.subscribed += res.subscribed;
      total.skipped += res.skipped;
      setProgress(Math.min(parsed.rows.length, i + CHUNK));
    }
    setOutcome(total);
    setBusy(false);
    router.refresh();
  }

  const optedIn = parsed?.rows.filter((r) => r.acceptsEmailMarketing).length ?? 0;
  const templateHref = `data:text/csv;charset=utf-8,${encodeURIComponent(CUSTOMER_CSV_TEMPLATE)}`;

  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
        Import
      </Button>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (busy) return;
          if (!next) reset();
          setOpen(next);
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Import customers by CSV</DialogTitle>
            <DialogDescription>
              Use a customer CSV exported from Shopify, or{" "}
              <a href={templateHref} download="customers-template.csv" className="underline underline-offset-2">
                this template
              </a>
              . Existing customers keep their details; empty names are filled in and tags are added.
            </DialogDescription>
          </DialogHeader>

          {!outcome && (
            <input
              type="file"
              accept=".csv,text/csv"
              disabled={busy}
              onChange={(e) => handleFile(e.target.files?.[0])}
              className="block w-full text-sm file:mr-3 file:rounded-md file:border file:bg-background file:px-3 file:py-1.5 file:text-sm"
            />
          )}

          {parsed && !outcome && (
            <div className="space-y-3 rounded-lg border p-3 text-sm">
              <p>
                {parsed.rows.length} customer{parsed.rows.length === 1 ? "" : "s"}
                {parsed.invalid > 0 && `, ${parsed.invalid} row${parsed.invalid === 1 ? "" : "s"} without a valid email skipped`}
                {parsed.hasConsentColumn && `. ${optedIn} accept email marketing.`}
              </p>
              {optedIn > 0 && (
                <div className="flex items-start gap-2">
                  <Checkbox id="import-consent" checked={consent} onCheckedChange={(c) => setConsent(c === true)} />
                  <Label htmlFor="import-consent" className="text-sm font-normal leading-snug">
                    These {optedIn} people agreed to receive marketing emails from this store. Without this, they&apos;re
                    imported as not subscribed. People who unsubscribed here stay unsubscribed.
                  </Label>
                </div>
              )}
              {busy && (
                <p className="text-muted-foreground">
                  Importing {progress} of {parsed.rows.length}…
                </p>
              )}
            </div>
          )}

          {outcome && (
            <div className="space-y-1 rounded-lg border p-3 text-sm">
              <p>
                {outcome.created} added, {outcome.updated} updated, {outcome.subscribed} subscribed
                {outcome.skipped > 0 && `, ${outcome.skipped} skipped`}.
              </p>
              {outcome.error && <p className="text-destructive">{outcome.error}</p>}
            </div>
          )}

          {error && <p className="text-sm text-destructive">{error}</p>}

          <DialogFooter>
            {outcome ? (
              <Button onClick={() => setOpen(false)}>Done</Button>
            ) : (
              <Button onClick={runImport} disabled={busy || !parsed || parsed.rows.length === 0}>
                {busy ? "Importing…" : "Import customers"}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
