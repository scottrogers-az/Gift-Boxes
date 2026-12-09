"use client";

import { useState } from "react";
import { AdminCard } from "@/components/admin/admin-card";
import { AdminBadge } from "@/components/admin/status-badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  addWebhookAction,
  connectLeadStackAction,
  deleteWebhookAction,
  rotateWebhookSecretAction,
  saveLowStockThresholdAction,
  saveSlackAction,
  sendSlackTestAction,
  sendWebhookTestAction,
  updateWebhookAction,
} from "../server/actions";
import {
  INTEGRATION_EVENTS,
  MAX_WEBHOOKS,
  type DeliveryStatus,
  type IntegrationEventType,
  type IntegrationSettings,
  type WebhookEndpoint,
} from "../types";

type Note = { tone: "ok" | "error"; text: string } | null;

function Message({ note }: { note: Note }) {
  if (!note) return null;
  return <p className={note.tone === "error" ? "text-sm text-destructive" : "text-sm text-emerald-700 dark:text-emerald-400"}>{note.text}</p>;
}

function LastDelivery({ delivery }: { delivery: DeliveryStatus | null }) {
  if (!delivery) return <span className="text-xs text-muted-foreground">No deliveries yet</span>;
  return (
    <span className="inline-flex items-center gap-2 text-xs text-muted-foreground">
      <AdminBadge tone={delivery.ok ? "success" : "critical"}>{delivery.ok ? "Delivered" : "Failed"}</AdminBadge>
      {new Date(delivery.at).toLocaleString()}
      {!delivery.ok && delivery.error ? ` · ${delivery.error}` : ""}
    </span>
  );
}

function EventPicker({
  value,
  onChange,
  slackOnly = false,
  idPrefix,
}: {
  value: IntegrationEventType[];
  onChange: (next: IntegrationEventType[]) => void;
  slackOnly?: boolean;
  idPrefix: string;
}) {
  const options = INTEGRATION_EVENTS.filter((e) => !slackOnly || e.slack);
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {options.map((e) => (
        <label key={e.type} htmlFor={`${idPrefix}-${e.type}`} className="flex items-center gap-2 text-sm">
          <Checkbox
            id={`${idPrefix}-${e.type}`}
            checked={value.includes(e.type)}
            onCheckedChange={(c) => onChange(c === true ? [...value, e.type] : value.filter((v) => v !== e.type))}
          />
          {e.label}
        </label>
      ))}
    </div>
  );
}

export function IntegrationsPanel({ initial }: { initial: IntegrationSettings }) {
  const [settings, setSettings] = useState(initial);
  return (
    <div className="space-y-4">
      <SlackCard settings={settings} onSaved={setSettings} />
      <LeadStackCard settings={settings} onSaved={setSettings} />
      <WebhooksCard settings={settings} onSaved={setSettings} />
      <LowStockCard settings={settings} onSaved={setSettings} />
      <PayloadCard />
    </div>
  );
}

type CardProps = { settings: IntegrationSettings; onSaved: (s: IntegrationSettings) => void };

function SlackCard({ settings, onSaved }: CardProps) {
  const [url, setUrl] = useState(settings.slack.url);
  const [events, setEvents] = useState(settings.slack.events);
  const [busy, setBusy] = useState<"save" | "test" | null>(null);
  const [note, setNote] = useState<Note>(null);
  const dirty = url !== settings.slack.url || [...events].sort().join() !== [...settings.slack.events].sort().join();

  async function save() {
    setBusy("save");
    setNote(null);
    const res = await saveSlackAction({ url, events });
    setBusy(null);
    if (!res.ok) return setNote({ tone: "error", text: res.error });
    onSaved(res.settings);
    setNote({ tone: "ok", text: url ? "Saved." : "Slack notifications are off." });
  }

  async function test() {
    setBusy("test");
    setNote(null);
    const res = await sendSlackTestAction();
    setBusy(null);
    if (!res.ok) return setNote({ tone: "error", text: res.error });
    onSaved({ ...settings, slack: { ...settings.slack, lastDelivery: res.delivery } });
    setNote(res.delivery.ok ? { tone: "ok", text: "Test message sent. Check your Slack channel." } : { tone: "error", text: res.delivery.error ?? "Slack didn't accept the message." });
  }

  return (
    <AdminCard
      title="Slack"
      description="Post new orders, refunds, new customers and low stock alerts to a Slack channel."
      actions={settings.slack.url ? <AdminBadge tone="success">On</AdminBadge> : <AdminBadge tone="neutral">Off</AdminBadge>}
    >
      <div className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="slack-url">Incoming webhook URL</Label>
          <Input id="slack-url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://hooks.slack.com/services/…" autoComplete="off" />
          <p className="text-xs text-muted-foreground">
            In Slack, open api.slack.com/apps → Create New App → From scratch, turn on Incoming Webhooks, add one for your channel and paste its URL here. Leave it empty to turn Slack off.
          </p>
        </div>
        <div className="space-y-2">
          <Label>Notify me about</Label>
          <EventPicker value={events} onChange={setEvents} slackOnly idPrefix="slack" />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={save} disabled={busy !== null || !dirty}>
            {busy === "save" ? "Saving…" : "Save"}
          </Button>
          <Button variant="outline" onClick={test} disabled={busy !== null || !settings.slack.url || dirty}>
            {busy === "test" ? "Sending…" : "Send test message"}
          </Button>
          {settings.slack.url && <LastDelivery delivery={settings.slack.lastDelivery} />}
        </div>
        <Message note={note} />
      </div>
    </AdminCard>
  );
}

function LeadStackCard({ settings, onSaved }: CardProps) {
  const endpoint = settings.webhooks.find((w) => w.kind === "leadstack") ?? null;
  const [code, setCode] = useState("");
  const [replacing, setReplacing] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [busy, setBusy] = useState<"connect" | "test" | "remove" | null>(null);
  const [note, setNote] = useState<Note>(null);
  const [tested, setTested] = useState<DeliveryStatus | null>(null);
  const delivery = tested && (!endpoint?.lastDelivery || tested.at >= endpoint.lastDelivery.at) ? tested : (endpoint?.lastDelivery ?? null);

  async function connect() {
    setBusy("connect");
    setNote(null);
    const res = await connectLeadStackAction(code);
    setBusy(null);
    if (!res.ok) return setNote({ tone: "error", text: res.error });
    onSaved(res.settings);
    setTested(res.delivery);
    setCode("");
    setReplacing(false);
    setConfirmRemove(false);
    setNote({ tone: "ok", text: "Connected. LeadStack received the test." });
  }

  async function test() {
    if (!endpoint) return;
    setBusy("test");
    setNote(null);
    const res = await sendWebhookTestAction(endpoint.id);
    setBusy(null);
    if (!res.ok) return setNote({ tone: "error", text: res.error });
    setTested(res.delivery);
    setNote(res.delivery.ok ? { tone: "ok", text: "LeadStack received the test." } : { tone: "error", text: res.delivery.error ?? "LeadStack didn't accept it." });
  }

  async function remove() {
    if (!endpoint) return;
    setBusy("remove");
    setNote(null);
    const res = await deleteWebhookAction(endpoint.id);
    setBusy(null);
    setConfirmRemove(false);
    if (!res.ok) return setNote({ tone: "error", text: res.error });
    onSaved(res.settings);
    setTested(null);
    setNote({ tone: "ok", text: "Disconnected. Orders are no longer sent to LeadStack." });
  }

  const form = (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <Label htmlFor="leadstack-code">Connection code</Label>
        <Input id="leadstack-code" value={code} onChange={(e) => setCode(e.target.value)} placeholder="https://your-crm.com/…#whsec_…" autoComplete="off" spellCheck={false} />
        <p className="text-xs text-muted-foreground">
          In LeadStack, open Settings → Online store, press Connect a store and paste the code it gives you here. The code holds a secret, so treat it like a password.
        </p>
      </div>
      <div className="flex gap-2">
        <Button onClick={connect} disabled={busy !== null || !code.trim()}>
          {busy === "connect" ? "Connecting…" : "Connect"}
        </Button>
        {replacing && (
          <Button variant="ghost" onClick={() => setReplacing(false)} disabled={busy !== null}>
            Cancel
          </Button>
        )}
      </div>
    </div>
  );

  return (
    <AdminCard
      title="LeadStack CRM"
      description="Send buyers and their orders to a LeadStack CRM: each buyer becomes a contact, orders and refunds show on their timeline, and LeadStack workflows can follow up."
      actions={endpoint ? <AdminBadge tone="success">Connected</AdminBadge> : <AdminBadge tone="neutral">Off</AdminBadge>}
    >
      <div className="space-y-4">
        {endpoint && !replacing ? (
          <div className="space-y-2">
            <code className="block truncate text-sm">{endpoint.url}</code>
            <p className="text-xs text-muted-foreground">Sends paid, fulfilled, refunded and cancelled orders and new customers. Test-mode orders are sent too; LeadStack ignores them.</p>
            <LastDelivery delivery={delivery} />
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={test} disabled={busy !== null}>
                {busy === "test" ? "Sending…" : "Send test"}
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setConfirmRemove(false);
                  setReplacing(true);
                }}
                disabled={busy !== null}
              >
                Use a new code
              </Button>
              {confirmRemove ? (
                <Button size="sm" variant="destructive" onClick={remove} disabled={busy !== null}>
                  {busy === "remove" ? "Disconnecting…" : "Confirm disconnect"}
                </Button>
              ) : (
                <Button size="sm" variant="ghost" onClick={() => setConfirmRemove(true)} disabled={busy !== null}>
                  Disconnect
                </Button>
              )}
            </div>
          </div>
        ) : (
          form
        )}
        <Message note={note} />
      </div>
    </AdminCard>
  );
}

function WebhooksCard({ settings, onSaved }: CardProps) {
  const [adding, setAdding] = useState(false);
  const endpoints = settings.webhooks.filter((w) => w.kind !== "leadstack");
  return (
    <AdminCard
      title="Webhooks"
      description="Send events as signed JSON to any URL: Zapier, Make, n8n, a CRM or your own code."
      actions={
        !adding && settings.webhooks.length < MAX_WEBHOOKS ? (
          <Button size="sm" variant="outline" onClick={() => setAdding(true)}>
            Add endpoint
          </Button>
        ) : null
      }
    >
      <div className="space-y-3">
        {endpoints.length === 0 && !adding && <p className="text-sm text-muted-foreground">No endpoints yet.</p>}
        {endpoints.map((w) => (
          <EndpointRow key={w.id} endpoint={w} onSaved={onSaved} />
        ))}
        {adding && (
          <EndpointForm
            initial={{ url: "", events: ["order.paid"], enabled: true }}
            submitLabel="Add endpoint"
            idPrefix="wh-new"
            onCancel={() => setAdding(false)}
            onSubmit={async (v) => {
              const res = await addWebhookAction(v);
              if (res.ok) {
                onSaved(res.settings);
                setAdding(false);
              }
              return res;
            }}
          />
        )}
      </div>
    </AdminCard>
  );
}

type EndpointValues = { url: string; events: IntegrationEventType[]; enabled: boolean };

function EndpointForm({
  initial,
  submitLabel,
  idPrefix,
  showEnabled = false,
  onSubmit,
  onCancel,
}: {
  initial: EndpointValues;
  submitLabel: string;
  idPrefix: string;
  showEnabled?: boolean;
  onSubmit: (v: EndpointValues) => Promise<{ ok: true } | { ok: false; error: string }>;
  onCancel: () => void;
}) {
  const [values, setValues] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<Note>(null);

  async function submit() {
    setBusy(true);
    setNote(null);
    const res = await onSubmit(values);
    setBusy(false);
    if (!res.ok) setNote({ tone: "error", text: res.error });
  }

  return (
    <div className="space-y-3 rounded-lg border p-3">
      <div className="space-y-1.5">
        <Label htmlFor={`${idPrefix}-url`}>Endpoint URL</Label>
        <Input
          id={`${idPrefix}-url`}
          value={values.url}
          onChange={(e) => setValues({ ...values, url: e.target.value })}
          placeholder="https://hooks.zapier.com/hooks/catch/…"
          autoComplete="off"
        />
      </div>
      <div className="space-y-2">
        <Label>Events</Label>
        <EventPicker value={values.events} onChange={(events) => setValues({ ...values, events })} idPrefix={idPrefix} />
      </div>
      {showEnabled && (
        <label htmlFor={`${idPrefix}-enabled`} className="flex items-center gap-2 text-sm">
          <Checkbox id={`${idPrefix}-enabled`} checked={values.enabled} onCheckedChange={(c) => setValues({ ...values, enabled: c === true })} />
          Active
        </label>
      )}
      <div className="flex gap-2">
        <Button size="sm" onClick={submit} disabled={busy}>
          {busy ? "Saving…" : submitLabel}
        </Button>
        <Button size="sm" variant="ghost" onClick={onCancel} disabled={busy}>
          Cancel
        </Button>
      </div>
      <Message note={note} />
    </div>
  );
}

function EndpointRow({ endpoint, onSaved }: { endpoint: WebhookEndpoint; onSaved: (s: IntegrationSettings) => void }) {
  const [editing, setEditing] = useState(false);
  const [showSecret, setShowSecret] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<Note>(null);
  const [tested, setTested] = useState<{ url: string; status: DeliveryStatus } | null>(null);
  const local = tested?.url === endpoint.url ? tested.status : null;
  const delivery = local && (!endpoint.lastDelivery || local.at >= endpoint.lastDelivery.at) ? local : endpoint.lastDelivery;

  async function run(kind: string, fn: () => Promise<{ ok: true; settings: IntegrationSettings } | { ok: false; error: string }>) {
    setBusy(kind);
    setNote(null);
    const res = await fn();
    setBusy(null);
    if (!res.ok) setNote({ tone: "error", text: res.error });
    else onSaved(res.settings);
  }

  async function test() {
    setBusy("test");
    setNote(null);
    const res = await sendWebhookTestAction(endpoint.id);
    setBusy(null);
    if (!res.ok) return setNote({ tone: "error", text: res.error });
    setTested({ url: endpoint.url, status: res.delivery });
    setNote(res.delivery.ok ? { tone: "ok", text: "Test event delivered." } : { tone: "error", text: res.delivery.error ?? "The endpoint didn't accept it." });
  }

  if (editing) {
    return (
      <EndpointForm
        initial={{ url: endpoint.url, events: endpoint.events, enabled: endpoint.enabled }}
        submitLabel="Save"
        idPrefix={`wh-${endpoint.id}`}
        showEnabled
        onCancel={() => setEditing(false)}
        onSubmit={async (v) => {
          const res = await updateWebhookAction(endpoint.id, v);
          if (res.ok) {
            onSaved(res.settings);
            setEditing(false);
            setNote(null);
          }
          return res;
        }}
      />
    );
  }

  const labels = endpoint.events.map((e) => INTEGRATION_EVENTS.find((x) => x.type === e)?.label ?? e);

  return (
    <div className="space-y-2 rounded-lg border p-3">
      <div className="flex flex-wrap items-center gap-2">
        <code className="min-w-0 flex-1 truncate text-sm">{endpoint.url}</code>
        <AdminBadge tone={endpoint.enabled ? "success" : "neutral"}>{endpoint.enabled ? "Active" : "Paused"}</AdminBadge>
      </div>
      <p className="text-xs text-muted-foreground">{labels.join(" · ")}</p>
      <LastDelivery delivery={delivery} />
      <div className="text-xs">
        <span className="text-muted-foreground">Signing secret: </span>
        {showSecret ? (
          <code className="break-all">{endpoint.secret}</code>
        ) : (
          <button type="button" className="cursor-pointer underline underline-offset-2" onClick={() => setShowSecret(true)}>
            Reveal
          </button>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="outline" onClick={test} disabled={busy !== null || !endpoint.enabled}>
          {busy === "test" ? "Sending…" : "Send test"}
        </Button>
        <Button size="sm" variant="outline" onClick={() => setEditing(true)} disabled={busy !== null}>
          Edit
        </Button>
        <Button size="sm" variant="outline" onClick={() => run("rotate", () => rotateWebhookSecretAction(endpoint.id))} disabled={busy !== null}>
          {busy === "rotate" ? "Rotating…" : "Rotate secret"}
        </Button>
        {confirmDelete ? (
          <Button size="sm" variant="destructive" onClick={() => run("delete", () => deleteWebhookAction(endpoint.id))} disabled={busy !== null}>
            {busy === "delete" ? "Deleting…" : "Confirm delete"}
          </Button>
        ) : (
          <Button size="sm" variant="ghost" onClick={() => setConfirmDelete(true)} disabled={busy !== null}>
            Delete
          </Button>
        )}
      </div>
      <Message note={note} />
    </div>
  );
}

function LowStockCard({ settings, onSaved }: CardProps) {
  const [value, setValue] = useState(String(settings.lowStockThreshold));
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<Note>(null);

  async function save() {
    if (!/^\d+$/.test(value.trim())) return setNote({ tone: "error", text: "Enter a whole number." });
    setBusy(true);
    setNote(null);
    const res = await saveLowStockThresholdAction(Number(value));
    setBusy(false);
    if (!res.ok) return setNote({ tone: "error", text: res.error });
    onSaved(res.settings);
    setNote({ tone: "ok", text: "Saved." });
  }

  return (
    <AdminCard title="Low stock alerts" description="A variant triggers a low stock event when a sale or adjustment takes its stock down to this number or below.">
      <div className="flex items-end gap-2">
        <div className="space-y-1.5">
          <Label htmlFor="low-stock">Threshold</Label>
          <Input id="low-stock" type="number" min={0} max={10000} value={value} onChange={(e) => setValue(e.target.value)} className="w-28" />
        </div>
        <Button onClick={save} disabled={busy || value === String(settings.lowStockThreshold)}>
          {busy ? "Saving…" : "Save"}
        </Button>
      </div>
      <div className="mt-2">
        <Message note={note} />
      </div>
    </AdminCard>
  );
}

const EXAMPLE = `POST <your URL>
webhook-id: evt_8fK2…
webhook-timestamp: 1765100000
webhook-signature: v1,<base64 HMAC-SHA256>

{
  "id": "evt_8fK2…",
  "type": "order.paid",
  "createdAt": "2026-12-07T04:00:00.000Z",
  "data": {
    "name": "#1042",
    "totalFormatted": "$129.00",
    "total": 12900,
    "customerName": "Jane Doe",
    "email": "jane@example.com",
    "lineItems": [ … ],
    "adminUrl": "https://your-store.com/admin/orders/…"
  }
}`;

function PayloadCard() {
  return (
    <AdminCard title="Payload and verification" description="What each webhook request looks like.">
      <div className="space-y-3 text-sm">
        <pre className="overflow-x-auto rounded-lg bg-muted p-3 text-xs leading-relaxed">{EXAMPLE}</pre>
        <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
          <li>Money amounts are in minor units (cents); each has a formatted twin such as totalFormatted.</li>
          <li>
            Requests follow the Standard Webhooks spec: the signature is an HMAC-SHA256 of <code>id.timestamp.body</code> keyed with the
            base64 part of your signing secret after <code>whsec_</code>. Use the id to ignore repeats.
          </li>
          <li>Failed deliveries are retried twice within a few seconds, then dropped. Respond with any 2xx status to confirm.</li>
          <li>Test sends carry <code>&quot;test&quot;: true</code> and a made-up order.</li>
        </ul>
      </div>
    </AdminCard>
  );
}
