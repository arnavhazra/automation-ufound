"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Download, RefreshCw } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { GlassPanel } from "@/components/glass-panel";
import { SERVICE_ZIPS } from "@/lib/apex/client-pack";
import { getLabState, postRetellWebhook } from "@/lib/client/lab-api";
import type { LabStateSnapshot, N8nFanoutPayload } from "@/lib/lab-types";
import type { RetellEvent, WebhookRecord } from "@/lib/types";
import { cn } from "@/lib/utils";

function formatTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat("en-US", {
      hour: "numeric",
      minute: "2-digit",
      second: "2-digit",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function isRetellBody(
  value: unknown,
): value is { event: RetellEvent; call: Record<string, unknown> } {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  const call = record.call;
  return (
    (record.event === "call_started" ||
      record.event === "call_ended" ||
      record.event === "call_analyzed") &&
    Boolean(call && typeof call === "object")
  );
}

export function OpsBoard() {
  const [lab, setLab] = useState<LabStateSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [replayNote, setReplayNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const snapshot = await getLabState();
      setLab(snapshot);
      setError(null);
      setSelectedId((current) => {
        if (current && snapshot.webhooks.some((row) => row.id === current)) {
          return current;
        }
        return snapshot.webhooks.at(-1)?.id ?? null;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load ops");
    }
  }, []);

  useEffect(() => {
    const boot = window.setTimeout(() => {
      void refresh();
    }, 0);
    const id = window.setInterval(() => {
      void refresh();
    }, 2000);
    return () => {
      window.clearTimeout(boot);
      window.clearInterval(id);
    };
  }, [refresh]);

  const selected = lab?.webhooks.find((row) => row.id === selectedId) ?? null;
  const jobZips = useMemo(
    () => new Set((lab?.jobs ?? []).map((job) => job.zip)),
    [lab?.jobs],
  );

  const sequence = useMemo(() => {
    const hooks = lab?.webhooks ?? [];
    const inbound = hooks.filter((row) => {
      const payload = row.payload as { call?: { direction?: string } } | undefined;
      return payload?.call?.direction !== "outbound";
    });
    const ended = inbound.filter((row) => row.event === "call_ended").at(-1);
    const analyzed = inbound.filter((row) => row.event === "call_analyzed").at(-1);
    return { ended, analyzed };
  }, [lab?.webhooks]);

  async function replayAnalyzed() {
    const target =
      selected?.event === "call_analyzed"
        ? selected
        : (lab?.webhooks.filter((row) => row.event === "call_analyzed").at(-1) ??
          null);
    if (!target || !isRetellBody(target.payload)) {
      setReplayNote("No call_analyzed payload to resend.");
      return;
    }
    setBusy(true);
    try {
      const result = await postRetellWebhook(target.payload);
      setReplayNote(
        result.duplicate
          ? `Duplicate blocked · ${result.idempotencyKey}`
          : `Accepted · ${result.idempotencyKey}`,
      );
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="flex min-h-0 flex-1 flex-col gap-4 p-4 md:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-muted-foreground">
            Ops · {lab?.clock ?? "lab clock"}
          </p>
          <h2 className="mt-1 text-2xl font-semibold tracking-tight">
            Dispatch board
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            Jobs, on-call rotation, and the Retell webhook inspector. Fan-out is
            idempotent on <span className="font-mono text-zinc-300">event + call_id</span>.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => void refresh()}>
            <RefreshCw className="h-4 w-4" />
            Refresh
          </Button>
          <Button size="sm" asChild>
            <a href="/n8n/apex-dual-agent-dispatch.json" download>
              <Download className="h-4 w-4" />
              n8n workflow
            </a>
          </Button>
        </div>
      </div>

      {error ? <p className="text-sm text-red-400">{error}</p> : null}

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 xl:grid-cols-2">
        <GlassPanel
          eyebrow="Jobs"
          title={`${lab?.jobs.length ?? 0} on the board`}
        >
          {!lab?.jobs.length ? (
            <p className="text-sm text-muted-foreground">
              No jobs yet. Run the dual-agent scenario on /console.
            </p>
          ) : (
            <ul className="space-y-3">
              {[...lab.jobs].reverse().map((job) => {
                const tech = lab.techs.find((row) => row.id === job.techId);
                return (
                  <li
                    key={job.id}
                    className="rounded-lg border border-zinc-800/80 bg-zinc-900/40 p-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-medium text-zinc-100">{job.customerName}</p>
                      <Badge
                        variant={
                          job.status === "tech_confirmed" ? "secondary" : "outline"
                        }
                      >
                        {job.status}
                      </Badge>
                    </div>
                    <p className="mt-1 font-mono text-[11px] text-zinc-500">
                      {job.id} · {job.zip} · {job.slot}
                    </p>
                    <p className="mt-2 text-sm text-zinc-300">{job.issue}</p>
                    <p className="mt-2 font-mono text-[11px] text-zinc-500">
                      {job.member ? "ApexCare · fee waived" : `Fee ${job.afterHoursFeeCents / 100}`}
                      {tech ? ` · ${tech.name}` : ""}
                      {job.etaMinutes ? ` · ETA ${job.etaMinutes}m` : ""}
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
        </GlassPanel>

        <GlassPanel eyebrow="On-call" title="Marcus / Priya / Devon">
          <ul className="space-y-2">
            {(lab?.techs ?? []).map((tech) => {
              const active = tech.id === lab?.onCall.id;
              return (
                <li
                  key={tech.id}
                  className={cn(
                    "flex items-center justify-between rounded-lg border px-3 py-2",
                    active
                      ? "border-emerald-500/40 bg-emerald-500/10"
                      : "border-zinc-800/80",
                  )}
                >
                  <div>
                    <p className="text-sm text-zinc-100">{tech.name}</p>
                    <p className="font-mono text-[11px] text-zinc-500">{tech.phone}</p>
                  </div>
                  {active ? (
                    <Badge className="bg-emerald-500/20 text-emerald-200">
                      On call
                    </Badge>
                  ) : (
                    <span className="font-mono text-[10px] uppercase tracking-wide text-zinc-600">
                      {tech.role}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
          <div className="mt-4">
            <p className="mb-2 text-[10px] uppercase tracking-[0.16em] text-zinc-500">
              Austin service ZIPs
            </p>
            <div className="flex flex-wrap gap-1.5">
              {SERVICE_ZIPS.map((zip) => (
                <span
                  key={zip}
                  className={cn(
                    "rounded-md border px-2 py-1 font-mono text-[11px]",
                    jobZips.has(zip)
                      ? "border-amber-400/40 bg-amber-400/10 text-amber-100"
                      : "border-zinc-800 text-zinc-500",
                  )}
                >
                  {zip}
                </span>
              ))}
            </div>
          </div>
        </GlassPanel>

        <GlassPanel
          eyebrow="Webhook inspector"
          title="call_ended then call_analyzed"
          actions={
            <Button
              size="xs"
              variant="outline"
              disabled={busy}
              onClick={() => void replayAnalyzed()}
            >
              Resend last analyzed
            </Button>
          }
        >
          <p className="mb-3 text-xs text-muted-foreground">
            Walkthrough order: inbound <span className="font-mono">call_ended</span>{" "}
            then <span className="font-mono">call_analyzed</span>. Idempotency key
            is <span className="font-mono">event:call_id</span>.
          </p>
          {sequence.ended && sequence.analyzed ? (
            <p className="mb-3 font-mono text-[11px] text-emerald-300/90">
              last inbound pair · ended {sequence.ended.callId.slice(-8)} →
              analyzed {sequence.analyzed.callId.slice(-8)}
              {sequence.ended.callId === sequence.analyzed.callId
                ? " · same call"
                : ""}
            </p>
          ) : (
            <p className="mb-3 text-xs text-zinc-500">
              Waiting for the dual-agent inbound hang-up.
            </p>
          )}
          {replayNote ? (
            <p className="mb-3 font-mono text-[11px] text-amber-200">{replayNote}</p>
          ) : null}
          {!lab?.webhooks.length ? (
            <p className="text-sm text-muted-foreground">No webhooks ingested.</p>
          ) : (
            <ol className="space-y-2">
              {lab.webhooks.map((row) => (
                <WebhookRow
                  key={row.id}
                  row={row}
                  active={row.id === selectedId}
                  onSelect={() => setSelectedId(row.id)}
                />
              ))}
            </ol>
          )}
        </GlassPanel>

        <GlassPanel eyebrow="n8n-shaped payload" title="Fan-out after call_analyzed">
          <N8nPane payload={lab?.n8nPayload ?? null} selected={selected} />
        </GlassPanel>
      </div>
    </section>
  );
}

function WebhookRow({
  row,
  active,
  onSelect,
}: {
  row: WebhookRecord;
  active: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className={cn(
        "w-full rounded-lg border px-3 py-2 text-left",
        active
          ? "border-zinc-600 bg-zinc-900/70"
          : "border-zinc-800/80 hover:border-zinc-700",
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-mono text-xs text-zinc-200">{row.event}</span>
        <div className="flex items-center gap-1.5">
          {row.duplicate ? (
            <Badge variant="destructive">duplicate</Badge>
          ) : null}
          <span className="font-mono text-[10px] text-zinc-500">
            {formatTime(row.receivedAt)}
          </span>
        </div>
      </div>
      <p className="mt-1 font-mono text-[10px] text-zinc-500">
        {row.idempotencyKey}
      </p>
      {row.sideEffects.length ? (
        <p className="mt-1 text-[11px] text-zinc-400">
          {row.sideEffects.map((effect) => effect.type).join(" · ")}
        </p>
      ) : null}
    </button>
  );
}

function N8nPane({
  payload,
  selected,
}: {
  payload: N8nFanoutPayload | null;
  selected: WebhookRecord | null;
}) {
  const body = payload ?? selected?.payload ?? null;
  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">
        Import{" "}
        <a
          className="underline underline-offset-4 hover:text-foreground"
          href="/n8n/apex-dual-agent-dispatch.json"
          download
        >
          /n8n/apex-dual-agent-dispatch.json
        </a>{" "}
        — webhook → idempotency → SMS/email → owner alert → outbound tech call.
      </p>
      {body ? (
        <pre className="overflow-x-auto rounded-lg border border-zinc-800/80 bg-zinc-950/80 p-3 font-mono text-[10px] leading-5 text-zinc-400">
          {JSON.stringify(body, null, 2)}
        </pre>
      ) : (
        <p className="text-sm text-muted-foreground">
          Fan-out appears after the first <span className="font-mono">call_analyzed</span>.
        </p>
      )}
    </div>
  );
}
