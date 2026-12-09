"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { createCampaignAction, deleteTemplateAction } from "@/features/email/server/actions";

export interface TemplateOption {
  id: string;
  name: string;
  description: string;
  saved?: boolean;
}

export function NewCampaignButton({ templates }: { templates: TemplateOption[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  function create(templateId: string) {
    setError("");
    startTransition(async () => {
      const res = await createCampaignAction(templateId);
      if (res.ok) router.push(`/admin/marketing/campaigns/${res.id}/edit`);
      else setError(res.error);
    });
  }

  function removeSaved(id: string) {
    startTransition(async () => {
      await deleteTemplateAction(id);
      router.refresh();
    });
  }

  return (
    <>
      <Button onClick={() => setOpen(true)}>Create campaign</Button>
      <Dialog open={open} onOpenChange={(next) => !pending && setOpen(next)}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Choose a template</DialogTitle>
            <DialogDescription>Templates use your theme&apos;s colours and logo. You can change everything after.</DialogDescription>
          </DialogHeader>
          <ul className="grid gap-2 sm:grid-cols-2">
            {templates.map((t) => (
              <li key={t.id} className="relative">
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => create(t.id)}
                  className="h-full w-full rounded-lg border p-4 text-left transition-colors hover:bg-muted disabled:opacity-60"
                >
                  <span className="block text-sm font-semibold">{t.name}</span>
                  <span className="mt-1 block text-[13px] text-muted-foreground">{t.description}</span>
                </button>
                {t.saved && (
                  <Button
                    variant="ghost"
                    size="icon"
                    className="absolute top-2 right-2 size-7"
                    aria-label={`Delete template ${t.name}`}
                    disabled={pending}
                    onClick={() => removeSaved(t.id.slice(6))}
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                )}
              </li>
            ))}
          </ul>
          {error && <p className="text-sm text-destructive">{error}</p>}
        </DialogContent>
      </Dialog>
    </>
  );
}
