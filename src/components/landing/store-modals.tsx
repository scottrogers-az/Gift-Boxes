"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { imageProps } from "@/lib/images";
import Link from "next/link";
import { getModalSettings, type ModalSettings } from "@/lib/firestore/settings";
import { ExitSignupForm } from "@/components/landing/exit-signup-form";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const SALE_SEEN_KEY = "sale_modal_seen_v";
const EXIT_SEEN_KEY = "exit_modal_seen";

function hashString(input: string): string {
  let hash = 0;
  for (let i = 0; i < input.length; i++) {
    hash = (hash << 5) - hash + input.charCodeAt(i);
    hash |= 0;
  }
  return hash.toString(36);
}

export function StoreModals() {
  const [settings, setSettings] = useState<ModalSettings | null>(null);
  const [saleOpen, setSaleOpen] = useState(false);
  const [exitOpen, setExitOpen] = useState(false);
  const exitTriggeredRef = useRef(false);

  useEffect(() => {
    getModalSettings()
      .then(setSettings)
      .catch(() => {});
  }, []);

  // Sale modal — scheduled after delay, shows once per campaign version
  useEffect(() => {
    if (!settings?.saleEnabled) return;
    const version = hashString(
      `${settings.saleHeadline}|${settings.saleMessage}|${settings.saleCtaUrl}`
    );
    const storageKey = `${SALE_SEEN_KEY}${version}`;
    try {
      if (window.localStorage.getItem(storageKey)) return;
    } catch {}

    const t = setTimeout(
      () => {
        try {
          window.localStorage.setItem(storageKey, "1");
        } catch {}
        setSaleOpen(true);
      },
      Math.max(0, settings.saleDelaySeconds) * 1000
    );

    return () => clearTimeout(t);
  }, [settings]);

  // Exit-intent — mouse leaves top of viewport (desktop only)
  useEffect(() => {
    if (!settings?.exitEnabled) return;
    if (typeof window === "undefined") return;
    if (window.matchMedia("(max-width: 768px)").matches) return;
    try {
      if (window.localStorage.getItem(EXIT_SEEN_KEY)) return;
    } catch {}

    function handleMouseLeave(e: MouseEvent) {
      if (exitTriggeredRef.current) return;
      if (e.clientY > 0) return;
      exitTriggeredRef.current = true;
      try {
        window.localStorage.setItem(EXIT_SEEN_KEY, "1");
      } catch {}
      setExitOpen(true);
    }

    document.addEventListener("mouseleave", handleMouseLeave);
    return () => document.removeEventListener("mouseleave", handleMouseLeave);
  }, [settings]);

  return (
    <>
      {settings?.saleEnabled && (
        <Dialog open={saleOpen} onOpenChange={setSaleOpen}>
          <DialogContent className="max-w-lg overflow-hidden p-0">
            {settings.saleImage && (
              <div className="bg-muted relative aspect-[16/9] w-full overflow-hidden">
                <Image
                  {...imageProps(settings.saleImage)}
                  alt=""
                  fill
                  className="object-cover"
                  sizes="(max-width: 768px) 100vw, 512px"
                />
              </div>
            )}
            <div className="space-y-4 p-6">
              <DialogHeader>
                <DialogTitle className="text-2xl">
                  {settings.saleHeadline}
                </DialogTitle>
                <DialogDescription>{settings.saleMessage}</DialogDescription>
              </DialogHeader>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Button
                  render={<Link href={settings.saleCtaUrl || "/products"} />}
                  nativeButton={false}
                  className="flex-1"
                  onClick={() => setSaleOpen(false)}
                >
                  {settings.saleCtaLabel || "Shop now"}
                </Button>
                <Button
                  variant="outline"
                  className="flex-1"
                  onClick={() => setSaleOpen(false)}
                >
                  No thanks
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      )}

      {settings?.exitEnabled && (
        <Dialog open={exitOpen} onOpenChange={setExitOpen}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle className="text-2xl">
                {settings.exitHeadline}
              </DialogTitle>
              <DialogDescription>{settings.exitMessage}</DialogDescription>
            </DialogHeader>
            {settings.exitMode === "signup" ? (
              <ExitSignupForm
                buttonLabel={settings.exitCtaLabel}
                discountCode={settings.exitDiscountCode}
                onDone={() => setExitOpen(false)}
              />
            ) : (
              <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                <Button
                  render={<Link href={settings.exitCtaUrl || "/products"} />}
                  nativeButton={false}
                  className="flex-1"
                  onClick={() => setExitOpen(false)}
                >
                  {settings.exitCtaLabel || "Get my discount"}
                </Button>
                <Button
                  variant="outline"
                  className="flex-1"
                  onClick={() => setExitOpen(false)}
                >
                  Not now
                </Button>
              </div>
            )}
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}
