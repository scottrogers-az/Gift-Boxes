"use client";

import { useEffect, useRef, useState } from "react";
import { Bold, Code, Heading2, Italic, Link2, List, ListOrdered, Underline } from "lucide-react";
import { cn } from "@/lib/utils";
import { RICH_TEXT_CLASSES } from "@/components/products/rich-text";

interface RichTextEditorProps {
  id?: string;
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
}

type Command = { icon: typeof Bold; label: string; run: () => void };

/**
 * Lightweight contentEditable editor. execCommand is deprecated but still supported by
 * every browser and keeps the bundle free of an editor dependency; output is sanitized
 * on the server.
 */
export function RichTextEditor({ id, value, onChange, placeholder }: RichTextEditorProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [showHtml, setShowHtml] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (el && el.innerHTML !== value) el.innerHTML = value;
  }, [value, showHtml]);

  function exec(command: string, arg?: string) {
    ref.current?.focus();
    document.execCommand(command, false, arg);
    onChange(ref.current?.innerHTML ?? "");
  }

  const commands: Command[] = [
    { icon: Bold, label: "Bold", run: () => exec("bold") },
    { icon: Italic, label: "Italic", run: () => exec("italic") },
    { icon: Underline, label: "Underline", run: () => exec("underline") },
    { icon: Heading2, label: "Heading", run: () => exec("formatBlock", "<h3>") },
    { icon: List, label: "Bulleted list", run: () => exec("insertUnorderedList") },
    { icon: ListOrdered, label: "Numbered list", run: () => exec("insertOrderedList") },
    {
      icon: Link2,
      label: "Link",
      run: () => {
        const url = window.prompt("Link URL (https://…)");
        if (url) exec("createLink", url);
      },
    },
  ];

  return (
    <div className="overflow-hidden rounded-lg border border-input focus-within:ring-3 focus-within:ring-ring/50">
      <div className="flex flex-wrap items-center gap-0.5 border-b bg-neutral-50 px-1.5 py-1 dark:bg-neutral-900">
        {commands.map(({ icon: Icon, label, run }) => (
          <button
            key={label}
            type="button"
            title={label}
            aria-label={label}
            disabled={showHtml}
            onMouseDown={(e) => e.preventDefault()}
            onClick={run}
            className="flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-black/5 hover:text-foreground disabled:opacity-40 dark:hover:bg-white/10"
          >
            <Icon className="size-4" />
          </button>
        ))}
        <button
          type="button"
          title={showHtml ? "Show formatted text" : "Show HTML"}
          aria-label="Toggle HTML"
          aria-pressed={showHtml}
          onClick={() => setShowHtml((v) => !v)}
          className={cn(
            "ml-auto flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-black/5 dark:hover:bg-white/10",
            showHtml && "bg-black/5 text-foreground dark:bg-white/10",
          )}
        >
          <Code className="size-4" />
        </button>
      </div>
      {showHtml ? (
        <textarea
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="block min-h-48 w-full resize-y bg-transparent p-3 font-mono text-xs outline-none"
        />
      ) : (
        <div
          id={id}
          ref={ref}
          role="textbox"
          aria-multiline="true"
          contentEditable
          suppressContentEditableWarning
          data-placeholder={placeholder}
          onInput={(e) => onChange(e.currentTarget.innerHTML)}
          className={cn(
            RICH_TEXT_CLASSES,
            "min-h-48 p-3 text-sm outline-none empty:before:text-muted-foreground empty:before:content-[attr(data-placeholder)]",
          )}
        />
      )}
    </div>
  );
}
