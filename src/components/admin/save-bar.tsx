"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";

interface SaveBarProps {
  dirty: boolean;
  saving?: boolean;
  message?: string;
  onSave: () => void;
  onDiscard: () => void;
}

/** Shopify-style contextual save bar: covers the top bar while a form has unsaved changes. */
export function SaveBar({
  dirty,
  saving = false,
  message = "Unsaved changes",
  onSave,
  onDiscard,
}: SaveBarProps) {
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  if (!dirty) return null;

  return (
    <div
      role="region"
      aria-label="Unsaved changes"
      className="fixed inset-x-0 top-0 z-50 flex h-14 items-center gap-3 bg-neutral-900 px-4 text-neutral-100 shadow-lg"
    >
      <p className="flex-1 truncate text-sm font-medium md:pl-56">{message}</p>
      <Button
        variant="ghost"
        size="sm"
        onClick={onDiscard}
        disabled={saving}
        className="text-neutral-100 hover:bg-white/10 hover:text-white"
      >
        Discard
      </Button>
      <Button
        size="sm"
        onClick={onSave}
        disabled={saving}
        className="bg-white text-neutral-900 hover:bg-neutral-200"
      >
        {saving ? "Saving…" : "Save"}
      </Button>
    </div>
  );
}
