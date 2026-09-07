import { createHmac, timingSafeEqual } from "node:crypto";

import { APEX } from "../apex/client-pack";
import { createId, webhookIdempotencyKey } from "../ids";
import { readStore, updateStore } from "../store";
import type {
  CallRecord,
  RetellEvent,
  WebhookRecord,
  WebhookSideEffect,
} from "../types";

const RETELL_EVENTS: RetellEvent[] = [
  "call_started",
  "call_ended",
  "call_analyzed",
];

export type RetellWebhookBody = {
  event?: string;
  call?: {
    call_id?: string;
    agent_id?: string;
    call_status?: string;
    from_number?: string;
    to_number?: string;
    direction?: "inbound" | "outbound";
    metadata?: Record<string, unknown>;
    [key: string]: unknown;
  };
  [key: string]: unknown;
};

export function isRetellEvent(value: string): value is RetellEvent {
  return (RETELL_EVENTS as string[]).includes(value);
}

export function verifyRetellSignature(
  rawBody: string,
  signatureHeader: string | null,
): { ok: boolean; mode: "lab" | "verified" | "rejected"; reason?: string } {
  const secret = process.env.RETELL_WEBHOOK_SECRET;
  if (!secret) {
    return { ok: true, mode: "lab", reason: "RETELL_WEBHOOK_SECRET unset" };
  }
  if (!signatureHeader) {
    return { ok: false, mode: "rejected", reason: "missing signature" };
  }

  const digest = createHmac("sha256", secret).update(rawBody).digest("hex");
  const expected = Buffer.from(digest);
  const received = Buffer.from(signatureHeader);
  if (expected.length !== received.length) {
    return { ok: false, mode: "rejected", reason: "bad signature" };
  }
  if (!timingSafeEqual(expected, received)) {
    return { ok: false, mode: "rejected", reason: "bad signature" };
  }
  return { ok: true, mode: "verified" };
}

function sideEffectsFor(
  event: RetellEvent,
  callId: string,
  jobId?: string,
  emergency?: boolean,
): WebhookSideEffect[] {
  if (event !== "call_analyzed") return [];

  const effects: WebhookSideEffect[] = [
    {
      type: "sms",
      to: "caller",
      body: `Apex Comfort: we logged your call (${callId}). A tech will follow up.`,
      jobId,
    },
    {
      type: "email",
      to: APEX.ownerEmail,
      body: `Call ${callId} analyzed. Job ${jobId ?? "none"}.`,
      jobId,
    },
  ];

  if (emergency) {
    effects.push({
      type: "owner_alert",
      to: APEX.ownerPhone,
      body: `Emergency page: call ${callId} / job ${jobId ?? "unassigned"}.`,
      jobId,
    });
  }

  return effects;
}

export async function ingestRetellWebhook(
  body: RetellWebhookBody,
): Promise<{ record: WebhookRecord; created: boolean }> {
  const event = body.event;
  const callId = body.call?.call_id;

  if (!event || !isRetellEvent(event) || !callId) {
    throw new Error("Invalid Retell webhook: event + call.call_id required");
  }

  const idempotencyKey = webhookIdempotencyKey(event, callId);
  const existing = (await readStore()).webhooks.find(
    (row) => row.idempotencyKey === idempotencyKey,
  );
  if (existing) {
    return {
      record: { ...existing, duplicate: true },
      created: false,
    };
  }

  const now = new Date().toISOString();
  const jobId =
    typeof body.call?.metadata?.jobId === "string"
      ? body.call.metadata.jobId
      : undefined;
  const emergency = body.call?.metadata?.emergency === true;

  const callPatch: CallRecord = {
    id: callId,
    direction: body.call?.direction === "outbound" ? "outbound" : "inbound",
    agentId: body.call?.agent_id ?? "apex-inbound",
    status:
      event === "call_started"
        ? "ongoing"
        : event === "call_ended"
          ? "ended"
          : "analyzed",
    fromNumber: body.call?.from_number,
    toNumber: body.call?.to_number,
    jobId,
    startedAt: event === "call_started" ? now : now,
    endedAt: event === "call_ended" || event === "call_analyzed" ? now : undefined,
    analyzedAt: event === "call_analyzed" ? now : undefined,
    metadata: body.call?.metadata,
  };

  const record: WebhookRecord = {
    id: createId("wh"),
    idempotencyKey,
    event,
    callId,
    payload: body,
    receivedAt: now,
    duplicate: false,
    sideEffects: sideEffectsFor(event, callId, jobId, emergency),
  };

  await updateStore((current) => {
    const calls = current.calls.some((row) => row.id === callId)
      ? current.calls.map((row) =>
          row.id === callId
            ? {
                ...row,
                ...callPatch,
                startedAt: row.startedAt,
                jobId: jobId ?? row.jobId,
                metadata: { ...row.metadata, ...callPatch.metadata },
              }
            : row,
        )
      : [...current.calls, callPatch];

    return {
      ...current,
      calls,
      webhooks: [...current.webhooks, record],
    };
  });

  return { record, created: true };
}

export function parseFunctionArgs(body: unknown): {
  name?: string;
  args: unknown;
  callId?: string;
  agentId?: string;
} {
  if (!body || typeof body !== "object") {
    return { args: {} };
  }
  const record = body as Record<string, unknown>;
  const call =
    record.call && typeof record.call === "object"
      ? (record.call as Record<string, unknown>)
      : undefined;
  return {
    name: typeof record.name === "string" ? record.name : undefined,
    args: record.args ?? record.parameters ?? record.args_parsed ?? {},
    callId: typeof call?.call_id === "string" ? call.call_id : undefined,
    agentId: typeof call?.agent_id === "string" ? call.agent_id : undefined,
  };
}
