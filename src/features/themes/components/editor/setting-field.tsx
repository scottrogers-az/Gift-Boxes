"use client";

import { useId } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FONT_OPTIONS } from "@/features/themes/font-options";
import { COLOR_SCHEMES, COLOR_SCHEME_OPTIONS, schemeColorKey } from "@/features/themes/theme-settings";
import type { SettingDef, SettingValue, SettingValues } from "@/features/themes/types";
import { cn } from "@/lib/utils";
import { ImageSetting, type UploadTarget } from "./image-setting";

export interface EditorResources {
  collections: { handle: string; title: string }[];
  products: { handle: string; title: string }[];
  menus: { handle: string; title: string }[];
  links: { label: string; url: string }[];
}

const selectClass =
  "h-8 w-full rounded-lg border border-input bg-transparent px-2 text-sm focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none";

export function SettingsForm({
  defs,
  values,
  onChange,
  resources,
  storageReady,
  themeSettings,
  uploadTarget,
}: {
  defs: SettingDef[];
  values: SettingValues;
  onChange: (id: string, value: SettingValue) => void;
  resources: EditorResources;
  storageReady: boolean;
  /** Theme settings, for previewing colour schemes. */
  themeSettings: SettingValues;
  /** Where image uploads go (default: the theme folder). */
  uploadTarget?: UploadTarget;
}) {
  if (defs.length === 0) return <p className="text-sm text-muted-foreground">This block has no settings.</p>;
  return (
    <div className="space-y-5">
      {defs.map((def) => (
        <SettingField
          key={def.id}
          def={def}
          value={values[def.id] ?? null}
          onChange={(v) => onChange(def.id, v)}
          resources={resources}
          storageReady={storageReady}
          themeSettings={themeSettings}
          uploadTarget={uploadTarget}
        />
      ))}
    </div>
  );
}

function SettingField({
  def,
  value,
  onChange,
  resources,
  storageReady,
  themeSettings,
  uploadTarget,
}: {
  def: SettingDef;
  value: SettingValue;
  onChange: (value: SettingValue) => void;
  resources: EditorResources;
  storageReady: boolean;
  themeSettings: SettingValues;
  uploadTarget?: UploadTarget;
}) {
  const id = useId();
  const listId = useId();
  if (def.type === "header") {
    return <h3 className="border-t pt-5 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase first:border-t-0 first:pt-0">{def.label}</h3>;
  }
  const text = typeof value === "string" ? value : value === null ? "" : String(value);

  let control: React.ReactNode;
  switch (def.type) {
    case "checkbox":
      return (
        <label htmlFor={id} className="flex cursor-pointer items-start gap-2.5 text-sm">
          <Checkbox id={id} checked={value === true} onCheckedChange={(c) => onChange(c === true)} className="mt-0.5" />
          <span>
            {def.label}
            {def.info && <span className="mt-0.5 block text-xs text-muted-foreground">{def.info}</span>}
          </span>
        </label>
      );
    case "text":
      control = <Input id={id} value={text} placeholder={def.placeholder} onChange={(e) => onChange(e.target.value)} className="h-8" />;
      break;
    case "url":
      control = (
        <>
          <Input
            id={id}
            value={text}
            list={listId}
            placeholder={def.placeholder ?? "Paste a link or search"}
            onChange={(e) => onChange(e.target.value)}
            className="h-8"
          />
          <datalist id={listId}>
            {resources.links.map((l) => (
              <option key={l.url} value={l.url}>
                {l.label}
              </option>
            ))}
          </datalist>
        </>
      );
      break;
    case "textarea":
    case "richtext":
      control = (
        <>
          <Textarea id={id} value={text} rows={def.type === "richtext" ? 5 : 3} onChange={(e) => onChange(e.target.value)} className="text-sm" />
          {def.type === "richtext" && (
            <p className="text-[11px] text-muted-foreground">Supports **bold**, *italic*, [links](/pages/about-us) and - lists.</p>
          )}
        </>
      );
      break;
    case "image":
      control = <ImageSetting id={id} value={text} onChange={onChange} storageReady={storageReady} uploadTarget={uploadTarget} />;
      break;
    case "color":
      control = (
        <div className="flex items-center gap-2">
          <input
            id={id}
            type="color"
            value={/^#[0-9a-f]{6}$/i.test(text) ? text : "#000000"}
            onChange={(e) => onChange(e.target.value.toUpperCase())}
            className="h-8 w-10 cursor-pointer rounded-md border bg-transparent p-0.5"
          />
          <Input
            value={text}
            onChange={(e) => onChange(e.target.value)}
            aria-label={`${def.label} hex value`}
            className="h-8 font-mono text-xs uppercase"
            maxLength={7}
          />
        </div>
      );
      break;
    case "color_scheme":
      control = (
        <div className="grid grid-cols-3 gap-1.5" role="radiogroup" aria-labelledby={`${id}-label`}>
          {COLOR_SCHEMES.map((scheme, i) => {
            const bg = String(themeSettings[schemeColorKey(scheme.id, "background")] ?? scheme.colors.background);
            const fg = String(themeSettings[schemeColorKey(scheme.id, "foreground")] ?? scheme.colors.foreground);
            const btn = String(themeSettings[schemeColorKey(scheme.id, "button")] ?? scheme.colors.button);
            const selected = text === scheme.id;
            return (
              <button
                key={scheme.id}
                type="button"
                role="radio"
                aria-checked={selected}
                aria-label={COLOR_SCHEME_OPTIONS[i].label}
                title={COLOR_SCHEME_OPTIONS[i].label}
                onClick={() => onChange(scheme.id)}
                className={cn(
                  "flex h-12 flex-col items-center justify-center gap-1 rounded-lg border text-sm",
                  selected ? "ring-2 ring-neutral-900 ring-offset-1" : "hover:border-neutral-400",
                )}
                style={{ background: bg, color: fg }}
              >
                <span className="font-serif leading-none">Aa</span>
                <span className="h-1.5 w-6 rounded-full" style={{ background: btn }} />
              </button>
            );
          })}
        </div>
      );
      break;
    case "font":
      control = (
        <select id={id} value={text} onChange={(e) => onChange(e.target.value)} className={selectClass}>
          {FONT_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      );
      break;
    case "select":
      control =
        def.options.length <= 3 ? (
          <div className="flex rounded-lg border p-0.5" role="radiogroup" aria-labelledby={`${id}-label`}>
            {def.options.map((o) => (
              <button
                key={o.value}
                type="button"
                role="radio"
                aria-checked={text === o.value}
                onClick={() => onChange(o.value)}
                className={cn(
                  "flex-1 rounded-md px-2 py-1 text-xs transition-colors",
                  text === o.value ? "bg-neutral-900 text-white" : "hover:bg-neutral-100",
                )}
              >
                {o.label}
              </button>
            ))}
          </div>
        ) : (
          <select id={id} value={text} onChange={(e) => onChange(e.target.value)} className={selectClass}>
            {def.options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        );
      break;
    case "range": {
      const n = typeof value === "number" ? value : def.default;
      control = (
        <div className="flex items-center gap-3">
          <input
            id={id}
            type="range"
            min={def.min}
            max={def.max}
            step={def.step ?? 1}
            value={n}
            onChange={(e) => onChange(Number(e.target.value))}
            className="flex-1 accent-neutral-900"
          />
          <span className="w-14 text-right text-xs text-muted-foreground tabular-nums">
            {n}
            {def.unit}
          </span>
        </div>
      );
      break;
    }
    case "collection":
    case "product":
    case "menu": {
      const options =
        def.type === "collection" ? resources.collections : def.type === "product" ? resources.products : resources.menus;
      control = (
        <select id={id} value={text} onChange={(e) => onChange(e.target.value)} className={selectClass}>
          <option value="">{def.type === "collection" ? "All products" : "None"}</option>
          {options.map((o) => (
            <option key={o.handle} value={o.handle}>
              {o.title}
            </option>
          ))}
        </select>
      );
      break;
    }
  }

  return (
    <div className="space-y-1.5">
      <label id={`${id}-label`} htmlFor={id} className="block text-[13px] font-medium">
        {def.label}
      </label>
      {control}
      {def.info && <p className="text-xs text-muted-foreground">{def.info}</p>}
    </div>
  );
}
