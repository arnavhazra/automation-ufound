import { NextResponse } from "next/server";

import {
  ingestRetellWebhook,
  verifyRetellSignature,
} from "@/lib/retell/ingest";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({
    ok: true,
    endpoint: "/api/webhooks/retell",
    events: ["call_started", "call_ended", "call_analyzed"],
    idempotency: "event + call_id",
    signature: process.env.RETELL_WEBHOOK_SECRET
      ? "required (X-Retell-Signature)"
      : "lab mode (secret unset)",
  });
}

export async function POST(request: Request) {
  const raw = await request.text();
  const signature =
    request.headers.get("x-retell-signature") ??
    request.headers.get("X-Retell-Signature");
  const verified = verifyRetellSignature(raw, signature);
  if (!verified.ok) {
    return NextResponse.json(
      { ok: false, error: verified.reason ?? "unauthorized" },
      { status: 401 },
    );
  }

  let body: unknown;
  try {
    body = raw ? JSON.parse(raw) : {};
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON" }, { status: 400 });
  }

  try {
    const { record, created } = await ingestRetellWebhook(
      body as Parameters<typeof ingestRetellWebhook>[0],
    );
    return NextResponse.json({
      received: true,
      duplicate: !created,
      idempotencyKey: record.idempotencyKey,
      event: record.event,
      callId: record.callId,
      sideEffects: record.sideEffects,
      signatureMode: verified.mode,
    });
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        error: error instanceof Error ? error.message : "Webhook rejected",
      },
      { status: 400 },
    );
  }
}
