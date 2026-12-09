"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ExternalLink, LogOut, Menu, Search, User } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { signOutUser } from "@/lib/firebase/auth";
import { storeHomeHref } from "@/lib/storefront/home-href";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

interface AdminTopBarProps {
  storeName: string;
  email: string | null;
  onMenuClick: () => void;
}

function initialsFor(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return (parts.length > 1 ? parts[0][0] + parts[1][0] : name.slice(0, 2)).toUpperCase();
}

export function AdminTopBar({ storeName, email, onMenuClick }: AdminTopBarProps) {
  const router = useRouter();
  const { user } = useAuth();
  const displayName = user?.displayName || email?.split("@")[0] || "Account";

  async function handleSignOut() {
    await signOutUser();
    router.push("/login");
    router.refresh();
  }

  return (
    <header className="fixed inset-x-0 top-0 z-40 flex h-14 items-center gap-3 bg-neutral-900 px-3 text-neutral-100 md:px-4">
      <Button
        variant="ghost"
        size="icon"
        className="text-neutral-100 hover:bg-white/10 hover:text-white md:hidden"
        onClick={onMenuClick}
        aria-label="Open navigation"
      >
        <Menu className="size-5" />
      </Button>

      <Link href="/admin" className="flex min-w-0 items-center gap-2 md:w-56">
        <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-white/15 text-xs font-bold">
          {initialsFor(storeName)}
        </span>
        <span className="truncate text-sm font-semibold">{storeName}</span>
      </Link>

      <div className="mx-auto hidden w-full max-w-xl sm:block">
        <label className="relative block">
          <span className="sr-only">Search</span>
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-neutral-400" />
          <input
            type="search"
            placeholder="Search"
            className="h-8 w-full rounded-lg border border-white/10 bg-white/10 pr-3 pl-8 text-sm text-neutral-100 placeholder:text-neutral-400 focus:bg-white/15 focus:outline-none"
          />
        </label>
      </div>

      <div className="ml-auto sm:ml-0">
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                variant="ghost"
                className="h-9 gap-2 px-1.5 text-neutral-100 hover:bg-white/10 hover:text-white"
              />
            }
          >
            <Avatar className="size-7">
              <AvatarFallback className="bg-emerald-600 text-[11px] font-semibold text-white">
                {initialsFor(displayName)}
              </AvatarFallback>
            </Avatar>
            <span className="hidden max-w-32 truncate text-sm lg:inline">
              {displayName}
            </span>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <div className="px-2 py-1.5">
              <p className="truncate text-sm font-medium">{displayName}</p>
              {email && (
                <p className="truncate text-xs text-muted-foreground">{email}</p>
              )}
            </div>
            <DropdownMenuSeparator />
            <DropdownMenuItem render={<Link href="/account" />}>
              <User className="mr-2 size-4" />
              Your account
            </DropdownMenuItem>
            <DropdownMenuItem
              render={<a href={storeHomeHref()} target="_blank" rel="noreferrer" />}
            >
              <ExternalLink className="mr-2 size-4" />
              View store
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={handleSignOut}>
              <LogOut className="mr-2 size-4" />
              Sign out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
