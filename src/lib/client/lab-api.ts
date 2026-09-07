import type { LabStateSnapshot } from "../lab-types";
import type { RetellEvent } from "../types";

export async function getLabState(): Promise<LabStateSnapshot> {
  const response = await fetch("/api/lab/state", { cache: "no-store" });
  if (!response.ok) {
    throw new Error(`Lab state failed (${response.status})`);
  }
  return (await response.json()) as LabStateSnapshot;
}

export async function getVoiceStatus(): Promise<{ live: boolean }> {
  const response = await fetch("/api/voice/status", { cache: "no-store" });
  if (!response.ok) return { live: false };
  return (await response.json()) as { live: boolean };
}

export async function invokeFunction(
  name: string,
  args: unknown,
  call: { call_id: string; agent_id: string },
): Promise<{ ok: boolean; tool: string; result?: unknown; error?: string }> {
  const response = await fetch(`/api/functions/${name}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    cache: "no-store",
    body: JSON.stringify({ name, args, call }),
  });
  return (await response.json()) as {
    ok: boolean;
    tool: string;
    result?: unknown;
    error?: string;
  };
}

export async function postRetellWebhook(body: {
  event: RetellEvent;
  call: Record<string, unknown>;
}): Promise<{
  received?: boolean;
  duplicate?: boolean;
  idempotencyKey?: string;
  event?: string;
  callId?: string;
  sideEffects?: unknown[];
  error?: string;
}> {
  const response = await fetch("/api/webhooks/retell", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    cache: "no-store",
    body: JSON.stringify(body),
  });
  return (await response.json()) as {
    received?: boolean;
    duplicate?: boolean;
    idempotencyKey?: string;
    event?: string;
    callId?: string;
    sideEffects?: unknown[];
    error?: string;
  };
}
