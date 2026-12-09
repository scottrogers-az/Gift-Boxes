"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  GripVertical,
  LayoutTemplate,
  Loader2,
  Monitor,
  Paintbrush,
  Plus,
  Smartphone,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { allowedIn } from "@/features/themes/normalize";
import type { ThemeSettingsGroup } from "@/features/themes/theme-settings";
import { discardThemeDraft, publishTheme, saveThemeDraft } from "@/features/themes/server/actions";
import {
  TEMPLATE_NAMES,
  type SectionSchema,
  type Theme,
  type ThemeSection,
  type ThemeTemplateName,
} from "@/features/themes/types";
import { cn } from "@/lib/utils";
import {
  addBlock,
  addSection,
  canAddBlock,
  getArea,
  moveBlock,
  moveSection,
  removeBlock,
  removeSection,
  rowSubtitle,
  setBlockSetting,
  setSectionSetting,
  templateForPath,
  toggleBlock,
  toggleSection,
  withPreviewParam,
  type Area,
  type Selection,
} from "./editor-state";
import { SettingsForm, type EditorResources } from "./setting-field";
import { ThemeStylePicker } from "./theme-style-picker";
import type { ThemeStyle } from "@/features/themes/theme-styles";

const TEMPLATE_LABELS: Record<ThemeTemplateName, string> = {
  index: "Home page",
  product: "Products",
  collection: "Collections",
  collections: "Collections list",
  page: "Pages",
  cart: "Cart",
  search: "Search",
  "404": "404 page",
  password: "Password",
};

const AREA_LABELS: Record<Area, string> = { header: "Header", template: "Template", footer: "Footer" };

interface ThemeEditorProps {
  initialTheme: Theme;
  publishedTheme: Theme;
  schemas: SectionSchema[];
  themeSettings: ThemeSettingsGroup[];
  styles: ThemeStyle[];
  resources: EditorResources;
  previewPaths: Record<ThemeTemplateName, string>;
  homePath: string;
  storageReady: boolean;
}

export function ThemeEditor({
  initialTheme,
  publishedTheme,
  schemas,
  themeSettings,
  styles,
  resources,
  previewPaths,
  homePath,
  storageReady,
}: ThemeEditorProps) {
  const [theme, setTheme] = useState(initialTheme);
  const [published, setPublished] = useState(publishedTheme);
  const [template, setTemplate] = useState<ThemeTemplateName>("index");
  const [selection, setSelection] = useState<Selection | null>(null);
  const [tab, setTab] = useState<"sections" | "settings">("sections");
  const [settingsGroup, setSettingsGroup] = useState<string | null>(null);
  const [device, setDevice] = useState<"desktop" | "mobile">("desktop");
  const [previewPath, setPreviewPath] = useState(previewPaths.index);
  const [previewKey, setPreviewKey] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ tone: "error" | "ok"; text: string } | null>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);

  const schemaFor = useCallback((type: string) => schemas.find((s) => s.type === type), [schemas]);
  const serialized = useMemo(() => JSON.stringify(theme), [theme]);
  const publishedSerialized = useMemo(() => JSON.stringify(published), [published]);
  const dirty = serialized !== publishedSerialized;
  const lastDraft = useRef(serialized);

  const postToPreview = useCallback((data: object) => {
    iframeRef.current?.contentWindow?.postMessage(data, window.location.origin);
  }, []);

  const reloadPreview = useCallback(() => {
    postToPreview({ type: "theme-editor:before-reload" });
    setPreviewKey((k) => k + 1);
  }, [postToPreview]);

  // Edits are written to the server draft, then the preview iframe reloads with it.
  useEffect(() => {
    if (serialized === lastDraft.current) return;
    setSyncing(true);
    const timer = setTimeout(async () => {
      const result = await saveThemeDraft(theme);
      lastDraft.current = serialized;
      setSyncing(false);
      if (result.ok) reloadPreview();
      else setMessage({ tone: "error", text: result.error });
    }, 500);
    return () => clearTimeout(timer);
  }, [serialized, theme, reloadPreview]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  useEffect(() => {
    function onMessage(e: MessageEvent) {
      if (e.origin !== window.location.origin || typeof e.data !== "object" || !e.data) return;
      if (e.source !== iframeRef.current?.contentWindow) return;
      if (e.data.type === "theme-preview:navigate" && typeof e.data.path === "string" && /^\/(?![/\\])/.test(e.data.path)) {
        const path = e.data.path as string;
        const next = templateForPath(path, homePath);
        setPreviewPath(path);
        if (next !== template) {
          setTemplate(next);
          if (selection?.area === "template") setSelection(null);
        }
      }
      if (e.data.type === "theme-preview:ready" && selection) {
        postToPreview({ type: "theme-editor:select-section", id: selection.sectionId });
      }
    }
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [homePath, selection, template, postToPreview]);

  function chooseTemplate(next: ThemeTemplateName) {
    setTemplate(next);
    setPreviewPath(previewPaths[next]);
    setSelection(null);
  }

  function select(sel: Selection | null) {
    setSelection(sel);
    if (sel) postToPreview({ type: "theme-editor:select-section", id: sel.sectionId });
  }

  async function handleSave() {
    setSaving(true);
    setMessage(null);
    const result = await publishTheme(theme);
    setSaving(false);
    if (!result.ok) {
      setMessage({ tone: "error", text: result.error });
      return;
    }
    const saved = JSON.stringify(result.theme);
    lastDraft.current = saved;
    setPublished(result.theme);
    setTheme(result.theme);
    setMessage({ tone: "ok", text: "Saved. Your store is updated." });
    reloadPreview();
  }

  async function handleDiscard() {
    if (!window.confirm("Discard all unsaved changes?")) return;
    const result = await discardThemeDraft();
    if (!result.ok) {
      setMessage({ tone: "error", text: result.error });
      return;
    }
    lastDraft.current = publishedSerialized;
    setTheme(published);
    setSelection(null);
    reloadPreview();
  }

  const ctx = (area: Area) => ({ theme, area, template });
  const selectedSection = selection ? getArea(theme, selection.area, template).sections.find((s) => s.id === selection.sectionId) : null;
  const selectedSchema = selectedSection ? schemaFor(selectedSection.type) : undefined;
  const selectedBlock = selection?.blockId ? selectedSection?.blocks.find((b) => b.id === selection.blockId) : undefined;
  const selectedBlockDef = selectedBlock ? selectedSchema?.blocks?.find((d) => d.type === selectedBlock.type) : undefined;

  let panel: React.ReactNode;
  if (tab === "settings") {
    const group = themeSettings.find((g) => g.id === settingsGroup);
    panel = group ? (
      <PanelFrame title={group.name} onBack={() => setSettingsGroup(null)}>
        <SettingsForm
          defs={group.settings}
          values={theme.settings}
          onChange={(key, value) => setTheme((t) => ({ ...t, settings: { ...t.settings, [key]: value } }))}
          resources={resources}
          storageReady={storageReady}
          themeSettings={theme.settings}
        />
      </PanelFrame>
    ) : (
      <>
        <ThemeStylePicker
          styles={styles}
          settings={theme.settings}
          onApply={(style) => {
            setTheme((t) => ({ ...t, settings: { ...t.settings, ...style.values } }));
            setMessage({ tone: "ok", text: `${style.name} style applied. Save to make it live.` });
          }}
        />
        <ul className="p-2">
          {themeSettings.map((g) => (
            <li key={g.id}>
              <button
                type="button"
                onClick={() => setSettingsGroup(g.id)}
                className="flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-sm hover:bg-neutral-100"
              >
                {g.name}
                <ChevronRight className="size-4 text-neutral-400" />
              </button>
            </li>
          ))}
        </ul>
      </>
    );
  } else if (selection && selectedSection && selectedSchema && selectedBlock && selectedBlockDef) {
    panel = (
      <PanelFrame
        title={selectedBlockDef.name}
        subtitle={selectedSchema.name}
        onBack={() => select({ area: selection.area, sectionId: selectedSection.id })}
        footer={
          <Button
            variant="destructive"
            size="sm"
            onClick={() => {
              setTheme(removeBlock(ctx(selection.area), selectedSection.id, selectedBlock.id));
              select({ area: selection.area, sectionId: selectedSection.id });
            }}
          >
            <Trash2 /> Remove block
          </Button>
        }
      >
        <SettingsForm
          defs={selectedBlockDef.settings}
          values={selectedBlock.settings}
          onChange={(key, value) => setTheme(setBlockSetting(ctx(selection.area), selectedSection.id, selectedBlock.id, key, value))}
          resources={resources}
          storageReady={storageReady}
          themeSettings={theme.settings}
        />
      </PanelFrame>
    );
  } else if (selection && selectedSection && selectedSchema) {
    panel = (
      <PanelFrame
        title={selectedSchema.name}
        subtitle={AREA_LABELS[selection.area]}
        onBack={() => select(null)}
        footer={
          !selectedSchema.main && (
            <Button
              variant="destructive"
              size="sm"
              onClick={() => {
                setTheme(removeSection(ctx(selection.area), selectedSection.id));
                select(null);
              }}
            >
              <Trash2 /> Remove section
            </Button>
          )
        }
      >
        <SettingsForm
          defs={selectedSchema.settings}
          values={selectedSection.settings}
          onChange={(key, value) => setTheme(setSectionSetting(ctx(selection.area), selectedSection.id, key, value))}
          resources={resources}
          storageReady={storageReady}
          themeSettings={theme.settings}
        />
        {selectedSchema.blocks && selectedSchema.blocks.length > 0 && (
          <BlockList
            schema={selectedSchema}
            section={selectedSection}
            onSelect={(blockId) => select({ area: selection.area, sectionId: selectedSection.id, blockId })}
            onToggle={(blockId) => setTheme(toggleBlock(ctx(selection.area), selectedSection.id, blockId))}
            onMove={(from, to) => setTheme(moveBlock(ctx(selection.area), selectedSection.id, from, to))}
            onAdd={(def) => {
              const result = addBlock(ctx(selection.area), selectedSection.id, def);
              setTheme(result.theme);
              select({ area: selection.area, sectionId: selectedSection.id, blockId: result.id });
            }}
          />
        )}
      </PanelFrame>
    );
  } else {
    panel = (
      <div className="space-y-1 p-2">
        {(["header", "template", "footer"] as const).map((area) => (
          <AreaList
            key={area}
            area={area}
            label={area === "template" ? TEMPLATE_LABELS[template] : AREA_LABELS[area]}
            sections={getArea(theme, area, template).sections}
            schemas={schemas}
            schemaFor={schemaFor}
            placement={area === "template" ? { kind: "template", name: template } : { kind: "group", name: area }}
            onSelect={(sectionId) => select({ area, sectionId })}
            onToggle={(sectionId) => setTheme(toggleSection(ctx(area), sectionId))}
            onMove={(from, to) => setTheme(moveSection(ctx(area), from, to))}
            onAdd={(schema) => {
              const result = addSection(ctx(area), schema, schema.presets[0]);
              setTheme(result.theme);
              select({ area, sectionId: result.id });
            }}
          />
        ))}
      </div>
    );
  }

  return (
    <div className="flex h-dvh flex-col bg-neutral-100 text-neutral-900">
      <header className="flex h-14 shrink-0 items-center gap-3 border-b bg-white px-3">
        <Link
          href="/admin/online-store/themes"
          aria-label="Exit theme editor"
          className="flex size-8 items-center justify-center rounded-lg hover:bg-neutral-100"
        >
          <ArrowLeft className="size-4" />
        </Link>
        <div className="hidden min-w-0 items-center gap-2 sm:flex">
          <span className="truncate text-sm font-semibold">{theme.name}</span>
          <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-medium text-emerald-800">Live</span>
        </div>
        <div className="flex flex-1 justify-center">
          <label className="sr-only" htmlFor="template-picker">
            Template
          </label>
          <div className="relative flex items-center">
            <LayoutTemplate className="pointer-events-none absolute left-2.5 size-4 text-neutral-500" />
            <select
              id="template-picker"
              value={template}
              onChange={(e) => chooseTemplate(e.target.value as ThemeTemplateName)}
              className="h-8 rounded-lg border bg-white pr-8 pl-8 text-sm font-medium"
            >
              {TEMPLATE_NAMES.map((name) => (
                <option key={name} value={name}>
                  {TEMPLATE_LABELS[name]}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="hidden items-center rounded-lg border p-0.5 md:flex" role="group" aria-label="Preview size">
          {(["desktop", "mobile"] as const).map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setDevice(d)}
              aria-pressed={device === d}
              aria-label={d === "desktop" ? "Desktop preview" : "Mobile preview"}
              className={cn("flex size-7 items-center justify-center rounded-md", device === d ? "bg-neutral-900 text-white" : "hover:bg-neutral-100")}
            >
              {d === "desktop" ? <Monitor className="size-4" /> : <Smartphone className="size-4" />}
            </button>
          ))}
        </div>
        <span className="hidden w-24 text-right text-xs text-neutral-500 lg:block" aria-live="polite">
          {syncing ? "Updating preview…" : dirty ? "Unsaved changes" : "All changes saved"}
        </span>
        {dirty && (
          <Button variant="ghost" size="sm" onClick={handleDiscard} disabled={saving}>
            Discard
          </Button>
        )}
        <Button size="sm" onClick={handleSave} disabled={!dirty || saving} className="min-w-16">
          {saving ? <Loader2 className="animate-spin" /> : "Save"}
        </Button>
      </header>

      {message && (
        <div
          role={message.tone === "error" ? "alert" : "status"}
          className={cn(
            "flex items-center justify-between gap-3 px-4 py-2 text-sm",
            message.tone === "error" ? "bg-red-50 text-red-800" : "bg-emerald-50 text-emerald-800",
          )}
        >
          {message.text}
          <button type="button" onClick={() => setMessage(null)} className="text-xs underline">
            Dismiss
          </button>
        </div>
      )}

      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        <aside className="flex max-h-[45dvh] w-full shrink-0 flex-col border-b bg-white md:max-h-none md:w-[340px] md:border-r md:border-b-0">
          <div className="flex shrink-0 gap-1 border-b p-2" role="tablist" aria-label="Editor panels">
            {(
              [
                ["sections", "Sections", LayoutTemplate],
                ["settings", "Theme settings", Paintbrush],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={tab === id}
                onClick={() => {
                  setTab(id);
                  setSettingsGroup(null);
                }}
                className={cn(
                  "flex flex-1 items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-sm",
                  tab === id ? "bg-neutral-900 text-white" : "hover:bg-neutral-100",
                )}
              >
                <Icon className="size-4" /> {label}
              </button>
            ))}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">{panel}</div>
        </aside>

        <div className="flex min-h-0 flex-1 items-stretch justify-center overflow-auto p-3 md:p-5">
          <div
            className={cn(
              "relative overflow-hidden rounded-xl bg-white shadow-[0_1px_3px_rgba(0,0,0,0.08),0_20px_40px_-20px_rgba(0,0,0,0.25)] transition-[width] duration-300",
              device === "mobile" ? "w-[390px] shrink-0" : "w-full",
            )}
          >
            <iframe
              key={previewKey}
              ref={iframeRef}
              src={withPreviewParam(previewPath)}
              title="Store preview"
              className="size-full min-h-[480px] border-0"
            />
            {syncing && (
              <span className="pointer-events-none absolute top-3 right-3 flex items-center gap-1.5 rounded-full bg-neutral-900/80 px-2.5 py-1 text-[11px] text-white">
                <Loader2 className="size-3 animate-spin" /> Updating
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function PanelFrame({
  title,
  subtitle,
  onBack,
  footer,
  children,
}: {
  title: string;
  subtitle?: string;
  onBack: () => void;
  footer?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-full flex-col">
      <div className="sticky top-0 z-10 flex items-center gap-2 border-b bg-white px-2 py-2">
        <button type="button" onClick={onBack} aria-label="Back" className="flex size-8 items-center justify-center rounded-lg hover:bg-neutral-100">
          <ChevronLeft className="size-4" />
        </button>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">{title}</p>
          {subtitle && <p className="truncate text-xs text-neutral-500">{subtitle}</p>}
        </div>
      </div>
      <div className="flex-1 space-y-6 p-4">{children}</div>
      {footer && <div className="border-t p-4">{footer}</div>}
    </div>
  );
}

function RowActions({
  hidden,
  onToggle,
  onUp,
  onDown,
  label,
}: {
  hidden: boolean;
  onToggle?: () => void;
  onUp?: () => void;
  onDown?: () => void;
  label: string;
}) {
  const btn = "flex size-7 items-center justify-center rounded-md text-neutral-500 hover:bg-neutral-200 hover:text-neutral-900 disabled:opacity-30";
  return (
    <div className="flex items-center opacity-100 md:opacity-0 md:group-focus-within/row:opacity-100 md:group-hover/row:opacity-100">
      {onUp && (
        <button type="button" className={btn} onClick={onUp} aria-label={`Move ${label} up`}>
          <ArrowUp className="size-3.5" />
        </button>
      )}
      {onDown && (
        <button type="button" className={btn} onClick={onDown} aria-label={`Move ${label} down`}>
          <ArrowDown className="size-3.5" />
        </button>
      )}
      {onToggle && (
        <button type="button" className={btn} onClick={onToggle} aria-label={hidden ? `Show ${label}` : `Hide ${label}`} aria-pressed={hidden}>
          {hidden ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
        </button>
      )}
    </div>
  );
}

function AreaList({
  area,
  label,
  sections,
  schemas,
  schemaFor,
  placement,
  onSelect,
  onToggle,
  onMove,
  onAdd,
}: {
  area: Area;
  label: string;
  sections: ThemeSection[];
  schemas: SectionSchema[];
  schemaFor: (type: string) => SectionSchema | undefined;
  placement: Parameters<typeof allowedIn>[1];
  onSelect: (id: string) => void;
  onToggle: (id: string) => void;
  onMove: (from: number, to: number) => void;
  onAdd: (schema: SectionSchema) => void;
}) {
  const [adding, setAdding] = useState(false);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const addable = schemas.filter(
    (s) => !s.main && allowedIn(s, placement) && !(area !== "template" && sections.some((x) => x.type === s.type)),
  );

  return (
    <section className={cn("pb-2", area !== "header" && "border-t pt-2")} aria-label={label}>
      <h2 className="px-3 pt-2 pb-1 text-[11px] font-semibold tracking-wider text-neutral-500 uppercase">{label}</h2>
      <ul>
        {sections.map((section, index) => {
          const schema = schemaFor(section.type);
          const name = schema?.name ?? section.type;
          const subtitle = rowSubtitle(section.settings);
          return (
            <li
              key={section.id}
              draggable={area === "template"}
              onDragStart={() => setDragIndex(index)}
              onDragOver={(e) => area === "template" && e.preventDefault()}
              onDrop={() => {
                if (dragIndex !== null) onMove(dragIndex, index);
                setDragIndex(null);
              }}
              onDragEnd={() => setDragIndex(null)}
              className={cn("group/row flex items-center gap-1 rounded-lg pr-1 hover:bg-neutral-100", dragIndex === index && "opacity-50")}
            >
              {area === "template" ? (
                <GripVertical className="ml-1 size-3.5 shrink-0 cursor-grab text-neutral-400" aria-hidden />
              ) : (
                <span className="ml-1 size-3.5 shrink-0" />
              )}
              <button
                type="button"
                onClick={() => onSelect(section.id)}
                className={cn("min-w-0 flex-1 py-2 pl-1 text-left", section.disabled && "text-neutral-400")}
              >
                <span className="block truncate text-sm">{name}</span>
                {subtitle && <span className="block truncate text-xs text-neutral-500">{subtitle}</span>}
              </button>
              <RowActions
                label={name}
                hidden={Boolean(section.disabled)}
                onToggle={schema?.main ? undefined : () => onToggle(section.id)}
                onUp={area === "template" && index > 0 ? () => onMove(index, index - 1) : undefined}
                onDown={area === "template" && index < sections.length - 1 ? () => onMove(index, index + 1) : undefined}
              />
            </li>
          );
        })}
      </ul>
      {addable.length > 0 && (
        <div className="px-1 pt-1">
          <button
            type="button"
            onClick={() => setAdding((a) => !a)}
            aria-expanded={adding}
            className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-sm font-medium text-blue-700 hover:bg-blue-50"
          >
            <Plus className="size-4" /> Add section
          </button>
          {adding && (
            <ul className="mt-1 rounded-lg border bg-white p-1 shadow-sm">
              {addable.map((schema) => (
                <li key={schema.type}>
                  <button
                    type="button"
                    onClick={() => {
                      onAdd(schema);
                      setAdding(false);
                    }}
                    className="w-full rounded-md px-3 py-2 text-left text-sm hover:bg-neutral-100"
                  >
                    {schema.presets[0]?.name ?? schema.name}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}

function BlockList({
  schema,
  section,
  onSelect,
  onToggle,
  onMove,
  onAdd,
}: {
  schema: SectionSchema;
  section: ThemeSection;
  onSelect: (blockId: string) => void;
  onToggle: (blockId: string) => void;
  onMove: (from: number, to: number) => void;
  onAdd: (def: NonNullable<SectionSchema["blocks"]>[number]) => void;
}) {
  const [adding, setAdding] = useState(false);
  const defs = (schema.blocks ?? []).filter((d) => canAddBlock(schema, section, d));
  return (
    <div className="border-t pt-5">
      <h3 className="mb-2 text-[11px] font-semibold tracking-wider text-neutral-500 uppercase">Blocks</h3>
      <ul>
        {section.blocks.map((block, index) => {
          const def = schema.blocks?.find((d) => d.type === block.type);
          const name = def?.name ?? block.type;
          const subtitle = rowSubtitle(block.settings);
          return (
            <li key={block.id} className="group/row flex items-center gap-1 rounded-lg pr-1 hover:bg-neutral-100">
              <button
                type="button"
                onClick={() => onSelect(block.id)}
                className={cn("min-w-0 flex-1 px-2 py-2 text-left", block.disabled && "text-neutral-400")}
              >
                <span className="block truncate text-sm">{name}</span>
                {subtitle && subtitle !== name && <span className="block truncate text-xs text-neutral-500">{subtitle}</span>}
              </button>
              <RowActions
                label={name}
                hidden={Boolean(block.disabled)}
                onToggle={() => onToggle(block.id)}
                onUp={index > 0 ? () => onMove(index, index - 1) : undefined}
                onDown={index < section.blocks.length - 1 ? () => onMove(index, index + 1) : undefined}
              />
            </li>
          );
        })}
      </ul>
      {defs.length > 0 && (
        <div className="pt-1">
          <button
            type="button"
            onClick={() => (defs.length === 1 ? onAdd(defs[0]) : setAdding((a) => !a))}
            aria-expanded={defs.length > 1 ? adding : undefined}
            className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-sm font-medium text-blue-700 hover:bg-blue-50"
          >
            <Plus className="size-4" /> Add block
          </button>
          {adding && defs.length > 1 && (
            <ul className="mt-1 rounded-lg border bg-white p-1 shadow-sm">
              {defs.map((def) => (
                <li key={def.type}>
                  <button
                    type="button"
                    onClick={() => {
                      onAdd(def);
                      setAdding(false);
                    }}
                    className="w-full rounded-md px-3 py-2 text-left text-sm hover:bg-neutral-100"
                  >
                    {def.name}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
