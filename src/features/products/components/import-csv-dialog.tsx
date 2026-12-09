"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useCurrency } from "@/context/currency-context";
import { parseShopifyProductCsv, type ParsedCsv } from "@/features/products/csv";
import {
  findExistingHandlesAction,
  importProductsAction,
} from "@/features/products/server/actions";

const MAX_FILE_BYTES = 15 * 1024 * 1024;
const CHUNK = 25;

interface Preview {
  fileName: string;
  parsed: ParsedCsv;
  existing: Set<string>;
}

interface Outcome {
  created: number;
  updated: number;
  skipped: number;
  errors: string[];
}

export function ImportCsvDialog({
  open,
  onOpenChange,
  onImported,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onImported: () => void;
}) {
  const [preview, setPreview] = useState<Preview | null>(null);
  const [overwrite, setOverwrite] = useState(true);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const currencyCode = useCurrency();

  function reset() {
    setPreview(null);
    setOutcome(null);
    setError("");
    setProgress(0);
  }

  async function handleFile(file: File | undefined) {
    reset();
    if (!file) return;
    if (file.size > MAX_FILE_BYTES) {
      setError("That file is larger than 15 MB. Split it into smaller files.");
      return;
    }
    setBusy(true);
    try {
      const parsed = parseShopifyProductCsv(await file.text(), currencyCode);
      const result = await findExistingHandlesAction(parsed.products.map((p) => p.handle));
      setPreview({
        fileName: file.name,
        parsed,
        existing: new Set(result.ok ? result.existing : []),
      });
    } catch {
      setError("Couldn't read that file. Make sure it's a CSV.");
    } finally {
      setBusy(false);
    }
  }

  async function runImport() {
    if (!preview) return;
    setBusy(true);
    setError("");
    const total: Outcome = { created: 0, updated: 0, skipped: 0, errors: [] };
    const items = preview.parsed.products;
    for (let i = 0; i < items.length; i += CHUNK) {
      const result = await importProductsAction(items.slice(i, i + CHUNK), overwrite);
      if (!result.ok) {
        total.errors.push(result.error);
        break;
      }
      total.created += result.created;
      total.updated += result.updated;
      total.skipped += result.skipped;
      total.errors.push(...result.errors);
      setProgress(Math.min(items.length, i + CHUNK));
    }
    setOutcome(total);
    setBusy(false);
    onImported();
  }

  const products = preview?.parsed.products ?? [];
  const existingCount = products.filter((p) => preview?.existing.has(p.handle)).length;
  const variantCount = products.reduce((n, p) => n + Math.max(1, p.variants.length), 0);
  const imageCount = products.reduce((n, p) => n + p.media.length, 0);

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (busy) return;
        if (!next) reset();
        onOpenChange(next);
      }}
    >
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Import products by CSV</DialogTitle>
          <DialogDescription>
            Use a product CSV exported from Shopify or from this store. Rows are grouped by
            Handle; images keep their original URLs.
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

        {preview && !outcome && (
          <div className="space-y-3 rounded-lg border p-3 text-sm">
            <p className="font-medium">{preview.fileName}</p>
            {products.length === 0 ? (
              <p className="text-muted-foreground">No products found in this file.</p>
            ) : (
              <ul className="space-y-1 text-muted-foreground">
                <li>
                  {products.length} product{products.length === 1 ? "" : "s"} ({products.length - existingCount} new,{" "}
                  {existingCount} already in your store)
                </li>
                <li>{variantCount} variants, {imageCount} images</li>
              </ul>
            )}
            {existingCount > 0 && (
              <label className="flex items-center gap-2">
                <Checkbox checked={overwrite} onCheckedChange={(c) => setOverwrite(c === true)} />
                Overwrite products that have the same handle
              </label>
            )}
            {preview.parsed.errors.length > 0 && (
              <ErrorList title="Rows that will be skipped" errors={preview.parsed.errors} />
            )}
          </div>
        )}

        {busy && preview && !outcome && progress > 0 && (
          <p className="text-sm text-muted-foreground">
            Imported {progress} of {products.length}…
          </p>
        )}

        {outcome && (
          <div className="space-y-2 rounded-lg border p-3 text-sm">
            <p className="font-medium">Import complete</p>
            <p className="text-muted-foreground">
              {outcome.created} created, {outcome.updated} updated
              {outcome.skipped ? `, ${outcome.skipped} skipped` : ""}.
            </p>
            {outcome.errors.length > 0 && <ErrorList title="Problems" errors={outcome.errors} />}
          </div>
        )}

        {error && <p className="text-sm text-destructive">{error}</p>}

        <DialogFooter>
          {outcome ? (
            <Button
              onClick={() => {
                reset();
                onOpenChange(false);
              }}
            >
              Done
            </Button>
          ) : (
            <>
              <Button variant="outline" disabled={busy} onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button disabled={busy || products.length === 0} onClick={runImport}>
                {busy ? "Working…" : "Import products"}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ErrorList({ title, errors }: { title: string; errors: string[] }) {
  return (
    <div>
      <p className="text-xs font-medium text-destructive">{title}</p>
      <ul className="mt-1 max-h-32 list-disc space-y-0.5 overflow-y-auto pl-5 text-xs text-muted-foreground">
        {errors.slice(0, 50).map((e, i) => (
          <li key={i}>{e}</li>
        ))}
      </ul>
    </div>
  );
}
