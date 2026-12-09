"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowLeft, ArrowUp, Monitor, Palette, Plus, Smartphone, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { SettingsForm, type EditorResources } from "@/features/themes/components/editor/setting-field";
import type { SettingValue } from "@/features/themes/types";
import { ADDABLE_BLOCK_TYPES, DESIGN_SETTINGS, EMAIL_BLOCKS, newBlock } from "@/features/email/blocks";
import { MAX_BLOCKS } from "@/features/email/normalize";
import { GenerateImageButton } from "@/features/ai-images/components/ai-image-dialog";
import { renderPreviewAction, saveCampaignDraftAction } from "@/features/email/server/actions";
import type { EmailBlockType, EmailCampaign, EmailDesign } from "@/features/email/types";

const SAVE_DELAY_MS = 800;
const PREVIEW_DELAY_MS = 400;
type SaveState = "saved" | "saving" | "unsaved" | "error";

export function CampaignEditor({
  campaign,
  resources,
  storageReady,
  backHref,
}: {
  campaign: EmailCampaign;
  /** Where Back and Review go: the campaign's review page, or the automations page. */
  backHref: string;
  resources: EditorResources;
  storageReady: boolean;
}) {
  const [name, setName] = useState(campaign.name);
  const [subject, setSubject] = useState(campaign.subject);
  const [previewText, setPreviewText] = useState(campaign.previewText);
  const [design, setDesign] = useState<EmailDesign>(campaign.design);
  const [selected, setSelected] = useState<string>("design");
  const [device, setDevice] = useState<"desktop" | "mobile">("desktop");
  const [saveState, setSaveState] = useState<SaveState>("saved");
  const [saveError, setSaveError] = useState("");
  const [previewHtml, setPreviewHtml] = useState("");
  const [previewError, setPreviewError] = useState<string | null>(null);
  // Notes the Email Wizard left for this draft (images that didn't finish, and so on).
  const [wizardNotes, setWizardNotes] = useState<string[]>([]);
  useEffect(() => {
    const key = `wizard-notes:${campaign.id}`;
    try {
      const stored = JSON.parse(sessionStorage.getItem(key) ?? "[]");
      if (Array.isArray(stored) && stored.length) setWizardNotes(stored.filter((n): n is string => typeof n === "string"));
      sessionStorage.removeItem(key);
    } catch {}
  }, [campaign.id]);
  const router = useRouter();
  const first = useRef(true);
  const editSeq = useRef(0);
  const savedSeq = useRef(0);
  const baseUpdatedAt = useRef(campaign.updatedAt);
  const latest = useRef({ name, subject, previewText, design });

  const draft = useMemo(() => ({ name, subject, previewText, design }), [name, subject, previewText, design]);

  // Saves the latest draft. Only the save of the newest edit may report "Saved".
  const saveNow = useCallback(async (): Promise<boolean> => {
    const seq = editSeq.current;
    if (seq === savedSeq.current) return true;
    setSaveState("saving");
    const res = await saveCampaignDraftAction(campaign.id, { ...latest.current, baseUpdatedAt: baseUpdatedAt.current });
    if (!res.ok) {
      setSaveState("error");
      setSaveError(res.error);
      return false;
    }
    baseUpdatedAt.current = res.campaign.updatedAt;
    savedSeq.current = Math.max(savedSeq.current, seq);
    setSaveError("");
    setSaveState(seq === editSeq.current ? "saved" : "unsaved");
    return true;
  }, [campaign.id]);

  useEffect(() => {
    latest.current = draft;
    if (first.current) {
      first.current = false;
      return;
    }
    editSeq.current += 1;
    setSaveState("unsaved");
    const t = setTimeout(saveNow, SAVE_DELAY_MS);
    return () => clearTimeout(t);
  }, [draft, saveNow]);

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (editSeq.current !== savedSeq.current) e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);

  async function leave(href: string) {
    if (await saveNow()) router.push(href);
  }

  useEffect(() => {
    let cancelled = false;
    const t = setTimeout(async () => {
      const res = await renderPreviewAction({ id: campaign.id, utm: campaign.utm }, design, previewText);
      if (cancelled) return;
      if (res.ok) {
        setPreviewHtml(res.html);
        setPreviewError(null);
      } else setPreviewError(res.error);
    }, PREVIEW_DELAY_MS);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [design, previewText, campaign.id, campaign.utm]);

  const blocks = design.blocks;
  const selectedBlock = blocks.find((b) => b.id === selected) ?? null;
  const presentTypes = new Set(blocks.map((b) => b.type));

  function updateBlockSetting(id: string, key: string, value: SettingValue) {
    setDesign((d) => ({
      ...d,
      blocks: d.blocks.map((b) =>
        b.id === id
          ? { ...b, settings: { ...b.settings, [key]: value }, placeholders: b.placeholders?.filter((p) => p !== key) }
          : b,
      ),
    }));
  }

  function move(id: string, delta: -1 | 1) {
    setDesign((d) => {
      const list = [...d.blocks];
      const i = list.findIndex((b) => b.id === id);
      const j = i + delta;
      // The footer stays last.
      if (i < 0 || j < 0 || j >= list.length - 1 || list[i].type === "footer") return d;
      [list[i], list[j]] = [list[j], list[i]];
      return { ...d, blocks: list };
    });
  }

  function remove(id: string) {
    setDesign((d) => ({ ...d, blocks: d.blocks.filter((b) => b.id !== id || EMAIL_BLOCKS[b.type].locked) }));
    if (selected === id) setSelected("design");
  }

  function add(type: EmailBlockType) {
    const block = newBlock(type);
    setDesign((d) => {
      const list = [...d.blocks];
      const footerIndex = list.findIndex((b) => b.type === "footer");
      const selectedIndex = list.findIndex((b) => b.id === selected);
      const at = selectedIndex >= 0 && selectedIndex < footerIndex ? selectedIndex + 1 : footerIndex;
      list.splice(at < 0 ? list.length : at, 0, block);
      return { ...d, blocks: list };
    });
    setSelected(block.id);
  }

  const statusText = { saved: "Saved", saving: "Saving…", unsaved: "Unsaved changes", error: saveError || "Couldn't save" }[saveState];

  return (
    <div className="flex h-dvh flex-col bg-neutral-100 dark:bg-neutral-950">
      <header className="flex h-14 shrink-0 items-center gap-3 border-b bg-background px-3">
        <Button variant="ghost" size="sm" onClick={() => leave(backHref)}>
          <ArrowLeft className="size-4" />
          Back
        </Button>
        <Input
          aria-label="Campaign name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={120}
          className="h-8 max-w-xs font-medium"
        />
        <span className={cn("text-xs", saveState === "error" ? "text-destructive" : "text-muted-foreground")}>{statusText}</span>
        <div className="ml-auto flex items-center gap-1">
          <Button variant={device === "desktop" ? "secondary" : "ghost"} size="icon" aria-label="Desktop preview" onClick={() => setDevice("desktop")}>
            <Monitor className="size-4" />
          </Button>
          <Button variant={device === "mobile" ? "secondary" : "ghost"} size="icon" aria-label="Mobile preview" onClick={() => setDevice("mobile")}>
            <Smartphone className="size-4" />
          </Button>
          <Button size="sm" className="ml-2" disabled={saveState === "saving"} onClick={() => leave(backHref)}>
            {campaign.automation ? "Done" : "Review"}
          </Button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        <aside className="flex w-[300px] shrink-0 flex-col overflow-y-auto border-r bg-background">
          <div className="space-y-3 border-b p-4">
            <div className="space-y-1.5">
              <Label htmlFor="email-subject" className="text-[13px]">Subject</Label>
              <Input id="email-subject" value={subject} maxLength={200} onChange={(e) => setSubject(e.target.value)} placeholder="What's this email about?" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="email-preview" className="text-[13px]">Preview text</Label>
              <Input id="email-preview" value={previewText} maxLength={200} onChange={(e) => setPreviewText(e.target.value)} placeholder="Shown after the subject in the inbox" />
            </div>
            <p className="text-xs text-muted-foreground">Personalise with {"{{first_name | there}}"}.</p>
          </div>

          <nav className="flex-1 p-2" aria-label="Email blocks">
            <button
              type="button"
              onClick={() => setSelected("design")}
              className={cn("flex w-full items-center gap-2 rounded-md px-2 py-2 text-left text-sm", selected === "design" ? "bg-muted font-medium" : "hover:bg-muted/60")}
            >
              <Palette className="size-4" />
              Email design
            </button>
            <ul className="mt-1 space-y-0.5">
              {blocks.map((b, i) => {
                const schema = EMAIL_BLOCKS[b.type];
                return (
                  <li key={b.id} className={cn("group flex items-center gap-1 rounded-md pr-1", selected === b.id ? "bg-muted" : "hover:bg-muted/60")}>
                    <button type="button" onClick={() => setSelected(b.id)} className={cn("flex-1 truncate px-2 py-2 text-left text-sm", selected === b.id && "font-medium")}>
                      {schema.name}
                      {b.placeholders?.length ? <span className="ml-1.5 text-xs text-amber-600">· edit text</span> : null}
                    </button>
                    {!schema.locked && (
                      <span className="flex opacity-0 group-hover:opacity-100 focus-within:opacity-100">
                        <Button variant="ghost" size="icon" className="size-7" aria-label="Move up" disabled={i === 0} onClick={() => move(b.id, -1)}>
                          <ArrowUp className="size-3.5" />
                        </Button>
                        <Button variant="ghost" size="icon" className="size-7" aria-label="Move down" disabled={i >= blocks.length - 2} onClick={() => move(b.id, 1)}>
                          <ArrowDown className="size-3.5" />
                        </Button>
                        <Button variant="ghost" size="icon" className="size-7" aria-label="Remove block" onClick={() => remove(b.id)}>
                          <Trash2 className="size-3.5" />
                        </Button>
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
            <div className="mt-3 flex items-center gap-2 px-1">
              <Plus className="size-4 text-muted-foreground" />
              <select
                aria-label="Add block"
                value=""
                disabled={blocks.length >= MAX_BLOCKS}
                onChange={(e) => e.target.value && add(e.target.value as EmailBlockType)}
                className="h-8 flex-1 rounded-lg border border-input bg-transparent px-2 text-sm"
              >
                <option value="">Add block…</option>
                {ADDABLE_BLOCK_TYPES.filter(
                  (t) =>
                    !(EMAIL_BLOCKS[t].unique && presentTypes.has(t)) && (t !== "cart" || campaign.automation === "abandoned_checkout"),
                ).map((t) => (
                  <option key={t} value={t}>
                    {EMAIL_BLOCKS[t].name}
                  </option>
                ))}
              </select>
            </div>
          </nav>
        </aside>

        <section className="w-[320px] shrink-0 overflow-y-auto border-r bg-background p-4">
          <h2 className="mb-4 text-sm font-semibold">{selectedBlock ? EMAIL_BLOCKS[selectedBlock.type].name : "Email design"}</h2>
          {selectedBlock?.type === "image" && (
            <div className="mb-4">
              <GenerateImageButton
                campaignId={campaign.id}
                products={resources.products}
                onPick={(src) => updateBlockSetting(selectedBlock.id, "image", src)}
              />
            </div>
          )}
          {selectedBlock ? (
            <SettingsForm
              key={selectedBlock.id}
              defs={EMAIL_BLOCKS[selectedBlock.type].settings}
              values={selectedBlock.settings}
              onChange={(key, value) => updateBlockSetting(selectedBlock.id, key, value)}
              resources={resources}
              storageReady={storageReady}
              themeSettings={{}}
              uploadTarget={{ folder: "email", ownerId: campaign.id }}
            />
          ) : (
            <SettingsForm
              defs={DESIGN_SETTINGS}
              values={design.settings}
              onChange={(key, value) => setDesign((d) => ({ ...d, settings: { ...d.settings, [key]: value } }))}
              resources={resources}
              storageReady={storageReady}
              themeSettings={{}}
            />
          )}
        </section>

        <main className="relative flex min-w-0 flex-1 justify-center overflow-auto p-6">
          {wizardNotes.length > 0 && (
            <div role="status" className="absolute top-8 left-1/2 z-10 max-w-md -translate-x-1/2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900 shadow dark:bg-amber-950 dark:text-amber-100">
              {wizardNotes.join(" ")}{" "}
              <button type="button" className="underline underline-offset-2" onClick={() => setWizardNotes([])}>
                Dismiss
              </button>
            </div>
          )}
          {previewError && (
            <p role="alert" className="absolute top-8 left-1/2 z-10 -translate-x-1/2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800 shadow dark:bg-red-950 dark:text-red-200">
              {previewError} Check the server logs for details.
            </p>
          )}
          <iframe
            title="Email preview"
            sandbox=""
            srcDoc={previewHtml}
            className={cn("h-full rounded-lg border bg-white shadow-sm transition-[width]", device === "mobile" ? "w-[390px]" : "w-full max-w-[720px]")}
          />
        </main>
      </div>
    </div>
  );
}
