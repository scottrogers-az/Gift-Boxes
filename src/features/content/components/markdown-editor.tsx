"use client";

import { useState } from "react";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { interpolate, renderMarkdown } from "@/features/content/markdown";

export function MarkdownEditor({
  id,
  value,
  onChange,
  previewVars,
  placeholder,
}: {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  previewVars?: Record<string, string>;
  placeholder?: string;
}) {
  const [tab, setTab] = useState<"write" | "preview">("write");
  const html = tab === "preview" ? renderMarkdown(previewVars ? interpolate(value, previewVars) : value) : "";

  return (
    <div className="overflow-hidden rounded-lg border">
      <div role="tablist" className="flex gap-1 border-b bg-neutral-50 px-1.5 py-1 dark:bg-neutral-900">
        {(["write", "preview"] as const).map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={cn(
              "rounded-md px-2.5 py-1 text-xs font-medium capitalize",
              tab === t ? "bg-white shadow-xs dark:bg-neutral-800" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {t}
          </button>
        ))}
        <span className="ml-auto self-center pr-1 text-[11px] text-muted-foreground">Markdown</span>
      </div>
      {tab === "write" ? (
        <Textarea
          id={id}
          value={value}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)}
          className="min-h-80 rounded-none border-0 font-mono text-[13px] focus-visible:ring-0"
        />
      ) : (
        <div
          className="prose prose-sm dark:prose-invert min-h-80 max-w-none p-4"
          dangerouslySetInnerHTML={{ __html: html || "<p><em>Nothing to preview.</em></p>" }}
        />
      )}
    </div>
  );
}
