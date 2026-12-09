"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, CornerDownRight, Plus, Trash2 } from "lucide-react";
import { AdminCard } from "@/components/admin/admin-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field, FormMessage, NativeSelect, useSettingsForm } from "@/features/settings/components/form-kit";
import { MENU_ITEM_TYPES, menuItemUrl } from "@/features/navigation/links";
import { deleteMenu, saveMenu } from "@/features/navigation/server/menu-actions";
import { MAX_MENU_DEPTH, type MenuItem, type MenuItemType } from "@/features/navigation/types";
import type { LinkTargets } from "@/features/navigation/server/link-targets";

function newItem(): MenuItem {
  return {
    id: `item-${Math.random().toString(36).slice(2, 8)}`,
    title: "",
    type: "http",
    resourceId: null,
    url: "",
    items: [],
  };
}

function move<T>(list: T[], from: number, to: number): T[] {
  if (to < 0 || to >= list.length) return list;
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

function ItemRow({
  item,
  depth,
  targets,
  canMoveUp,
  canMoveDown,
  onChange,
  onRemove,
  onMove,
}: {
  item: MenuItem;
  depth: number;
  targets: LinkTargets;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onChange: (item: MenuItem) => void;
  onRemove: () => void;
  onMove: (delta: number) => void;
}) {
  const typeInfo = MENU_ITEM_TYPES.find((t) => t.value === item.type);
  const options = targets[item.type] ?? [];
  const set = (patch: Partial<MenuItem>) => {
    const next = { ...item, ...patch };
    onChange({ ...next, url: menuItemUrl(next.type, next.resourceId, next.url) });
  };

  return (
    <li className="space-y-2">
      <div className="flex flex-wrap items-end gap-2 rounded-lg border p-2.5">
        {depth > 1 && <CornerDownRight className="mb-2 size-4 text-muted-foreground" />}
        <Field label="Label" className="min-w-36 flex-1">
          {(id) => <Input id={id} value={item.title} onChange={(e) => set({ title: e.target.value })} />}
        </Field>
        <Field label="Link" className="w-40">
          {(id) => (
            <NativeSelect
              id={id}
              value={item.type}
              onChange={(e) => {
                const type = e.target.value as MenuItemType;
                set({ type, resourceId: targets[type]?.[0]?.handle ?? null, url: type === "http" ? item.url : "" });
              }}
              options={MENU_ITEM_TYPES.map((t) => ({ value: t.value, label: t.label }))}
            />
          )}
        </Field>
        {typeInfo?.needsResource && (
          <Field label={typeInfo.label} className="min-w-40 flex-1">
            {(id) => (
              <NativeSelect
                id={id}
                value={item.resourceId ?? ""}
                onChange={(e) => set({ resourceId: e.target.value || null })}
                options={[
                  { value: "", label: `Choose a ${typeInfo.label.toLowerCase()}` },
                  ...options.map((o) => ({ value: o.handle, label: o.title })),
                  ...(item.resourceId && !options.some((o) => o.handle === item.resourceId)
                    ? [{ value: item.resourceId, label: item.resourceId }]
                    : []),
                ]}
              />
            )}
          </Field>
        )}
        {item.type === "http" && (
          <Field label="URL" className="min-w-40 flex-1">
            {(id) => (
              <Input id={id} value={item.url === "#" ? "" : item.url} placeholder="https:// or /path" onChange={(e) => set({ url: e.target.value })} />
            )}
          </Field>
        )}
        <div className="flex gap-0.5">
          <Button type="button" variant="ghost" size="icon-sm" aria-label="Move up" disabled={!canMoveUp} onClick={() => onMove(-1)}>
            <ArrowUp />
          </Button>
          <Button type="button" variant="ghost" size="icon-sm" aria-label="Move down" disabled={!canMoveDown} onClick={() => onMove(1)}>
            <ArrowDown />
          </Button>
          <Button type="button" variant="ghost" size="icon-sm" aria-label="Remove item" onClick={onRemove}>
            <Trash2 />
          </Button>
        </div>
      </div>
      {depth < MAX_MENU_DEPTH && (
        <div className="space-y-2 pl-6">
          <ItemList items={item.items} depth={depth + 1} targets={targets} onChange={(items) => onChange({ ...item, items })} />
        </div>
      )}
    </li>
  );
}

function ItemList({
  items,
  depth,
  targets,
  onChange,
}: {
  items: MenuItem[];
  depth: number;
  targets: LinkTargets;
  onChange: (items: MenuItem[]) => void;
}) {
  return (
    <>
      {items.length > 0 && (
        <ul className="space-y-2">
          {items.map((item, i) => (
            <ItemRow
              key={item.id}
              item={item}
              depth={depth}
              targets={targets}
              canMoveUp={i > 0}
              canMoveDown={i < items.length - 1}
              onChange={(next) => onChange(items.map((it, j) => (j === i ? next : it)))}
              onRemove={() => onChange(items.filter((_, j) => j !== i))}
              onMove={(delta) => onChange(move(items, i, i + delta))}
            />
          ))}
        </ul>
      )}
      <Button type="button" variant={depth === 1 ? "outline" : "ghost"} size="sm" onClick={() => onChange([...items, newItem()])}>
        <Plus /> {depth === 1 ? "Add menu item" : "Add sub-item"}
      </Button>
    </>
  );
}

export function MenuEditor({
  handle,
  initial,
  targets,
  deletable,
}: {
  handle: string | null;
  initial: { title: string; handle: string; items: MenuItem[] };
  targets: LinkTargets;
  deletable: boolean;
}) {
  const router = useRouter();
  const [deleting, startDelete] = useTransition();
  const [deleteError, setDeleteError] = useState("");
  const form = useSettingsForm(initial, async (value) => {
    const result = await saveMenu(handle, value);
    if (result.ok && !handle) router.replace(`/admin/content/menus/${result.handle}`);
    return result;
  });
  const { value, update } = form;

  function remove() {
    if (!handle || !confirm(`Delete the “${value.title}” menu?`)) return;
    startDelete(async () => {
      const result = await deleteMenu(handle);
      if (!result.ok) return setDeleteError(result.error);
      router.push("/admin/content/menus");
      router.refresh();
    });
  }

  return (
    <>
      {form.saveBar}
      <FormMessage error={form.error || deleteError} notice={form.notice} />
      <AdminCard>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Name">
            {(id) => <Input id={id} value={value.title} onChange={(e) => update({ title: e.target.value })} />}
          </Field>
          <Field label="Handle" hint={handle ? "Themes use the handle to find this menu." : "Leave empty to generate from the name."}>
            {(id) => (
              <Input id={id} value={value.handle} disabled={Boolean(handle)} onChange={(e) => update({ handle: e.target.value })} />
            )}
          </Field>
        </div>
      </AdminCard>
      <AdminCard title="Menu items" description={`Items can be nested up to ${MAX_MENU_DEPTH} levels. Items without a label are dropped when you save.`}>
        <div className="space-y-2">
          <ItemList items={value.items} depth={1} targets={targets} onChange={(items) => update({ items })} />
        </div>
      </AdminCard>
      {deletable && (
        <div>
          <Button variant="destructive" size="sm" onClick={remove} disabled={deleting}>
            Delete menu
          </Button>
        </div>
      )}
    </>
  );
}
