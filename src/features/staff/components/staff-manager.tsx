"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Copy } from "lucide-react";
import { AdminCard } from "@/components/admin/admin-card";
import { AdminBadge } from "@/components/admin/status-badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  inviteStaff,
  removeStaffMember,
  revokeStaffInvite,
} from "@/features/staff/server/actions";
import {
  STAFF_PERMISSION_OPTIONS,
  hasPermission,
} from "@/features/staff/permissions";
import type {
  PermissionGrant,
  StaffInvite,
  StaffMember,
  StaffPermission,
  StaffRole,
} from "@/features/staff/types";

interface StaffManagerProps {
  staff: StaffMember[];
  invites: StaffInvite[];
  viewer: { uid: string; role: StaffRole; permissions: PermissionGrant[] };
}

function permissionSummary(member: { role: StaffRole; permissions: PermissionGrant[] }) {
  if (member.role === "owner" || member.permissions.includes("*")) return "All permissions";
  const labels = STAFF_PERMISSION_OPTIONS.filter((o) =>
    member.permissions.includes(o.value),
  ).map((o) => o.label);
  return labels.length ? labels.join(", ") : "No permissions";
}

export function StaffManager({ staff, invites, viewer }: StaffManagerProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [email, setEmail] = useState("");
  const [selected, setSelected] = useState<Set<StaffPermission>>(new Set());
  const [error, setError] = useState("");
  const [inviteResult, setInviteResult] = useState<{ link: string; emailed: boolean } | null>(null);
  const [copied, setCopied] = useState(false);

  const grantable = STAFF_PERMISSION_OPTIONS.filter((o) =>
    hasPermission(viewer.role, viewer.permissions, o.value),
  );

  function togglePermission(value: StaffPermission, checked: boolean) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (checked) next.add(value);
      else next.delete(value);
      return next;
    });
  }

  function run(action: () => Promise<{ ok: boolean; error?: string }>) {
    setError("");
    startTransition(async () => {
      const result = await action();
      if (!result.ok) setError(result.error ?? "Something went wrong.");
      router.refresh();
    });
  }

  function handleInvite(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setInviteResult(null);
    setCopied(false);
    startTransition(async () => {
      const result = await inviteStaff({ email, permissions: Array.from(selected) });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setInviteResult({ link: result.link, emailed: result.emailed });
      setEmail("");
      setSelected(new Set());
      router.refresh();
    });
  }

  async function copyLink(link: string) {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <>
      {error && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800 dark:bg-red-950 dark:text-red-200">
          {error}
        </p>
      )}

      <AdminCard
        title="Staff"
        description="People who can sign in to the admin. The owner always has full access."
        padded={false}
      >
        <ul className="divide-y border-t">
          {staff.map((member) => (
            <li key={member.uid} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="truncate text-sm font-medium">
                    {member.displayName || member.email}
                  </span>
                  {member.role === "owner" && <AdminBadge tone="info">Owner</AdminBadge>}
                  {member.uid === viewer.uid && <AdminBadge>You</AdminBadge>}
                </div>
                <p className="truncate text-[13px] text-muted-foreground">{member.email}</p>
                <p className="text-xs text-muted-foreground">{permissionSummary(member)}</p>
              </div>
              {member.role !== "owner" && member.uid !== viewer.uid && (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={pending}
                  onClick={() => {
                    if (confirm(`Remove ${member.email} from staff?`)) {
                      run(() => removeStaffMember(member.uid));
                    }
                  }}
                >
                  Remove
                </Button>
              )}
            </li>
          ))}
        </ul>
      </AdminCard>

      {invites.length > 0 && (
        <AdminCard title="Pending invitations" padded={false}>
          <ul className="divide-y border-t">
            {invites.map((invite) => (
              <li key={invite.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-sm font-medium">{invite.email}</span>
                    <AdminBadge tone="attention">Invited</AdminBadge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {permissionSummary({ role: "staff", permissions: invite.permissions })}
                  </p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={pending}
                  onClick={() => run(() => revokeStaffInvite(invite.id))}
                >
                  Revoke
                </Button>
              </li>
            ))}
          </ul>
        </AdminCard>
      )}

      <AdminCard
        title="Add staff"
        description="They'll get an email invitation to create an account with these permissions."
      >
        <form onSubmit={handleInvite} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="invite-email">Email</Label>
            <Input
              id="invite-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              required
            />
          </div>
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Permissions</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {grantable.map((option) => (
                <label
                  key={option.value}
                  className="flex cursor-pointer items-start gap-2 rounded-lg border p-2.5 text-sm hover:bg-neutral-50 dark:hover:bg-neutral-900"
                >
                  <Checkbox
                    className="mt-0.5"
                    checked={selected.has(option.value)}
                    onCheckedChange={(checked) =>
                      togglePermission(option.value, checked === true)
                    }
                  />
                  <span>
                    <span className="block font-medium">{option.label}</span>
                    <span className="block text-xs text-muted-foreground">
                      {option.description}
                    </span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          <div className="flex justify-end">
            <Button type="submit" disabled={pending || selected.size === 0}>
              {pending ? "Sending…" : "Send invite"}
            </Button>
          </div>
        </form>

        {inviteResult && (
          <div className="mt-4 rounded-lg border bg-neutral-50 p-3 text-sm dark:bg-neutral-900">
            <p className="font-medium">
              {inviteResult.emailed
                ? "Invitation sent."
                : "Invitation created. Email isn't configured, so share this link:"}
            </p>
            <div className="mt-2 flex items-center gap-2">
              <Input readOnly value={inviteResult.link} className="font-mono text-xs" />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => copyLink(inviteResult.link)}
              >
                <Copy className="mr-1 size-3.5" />
                {copied ? "Copied" : "Copy"}
              </Button>
            </div>
          </div>
        )}
      </AdminCard>
    </>
  );
}
