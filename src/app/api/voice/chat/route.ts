import { convertToModelMessages, isStepCount, streamText, type UIMessage } from "ai";
import { NextResponse } from "next/server";

import { OUTBOUND_AGENT_PROMPT } from "@/lib/apex/outbound-prompt";
import { formatApexStamp, LAB_NOW } from "@/lib/clock";
import { isLiveVoiceEnabled } from "@/lib/lab-context";
import { getActivePrompt } from "@/lib/store";
import { voiceToolsFor } from "@/lib/voice/tools";
import type { CallDirection } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function isDirection(value: unknown): value is CallDirection {
  return value === "inbound" || value === "outbound";
}

export async function POST(request: Request) {
  if (!isLiveVoiceEnabled()) {
    return NextResponse.json(
      {
        ok: false,
        error: "live_unavailable",
        useTheater: true,
        message:
          "Live mic needs AI_GATEWAY_API_KEY or Vercel OIDC. Use the scenario theater — it is the guaranteed walkthrough.",
      },
      { status: 503 },
    );
  }

  const body = (await request.json().catch(() => ({}))) as {
    direction?: CallDirection;
    callId?: string;
    jobId?: string;
    messages?: UIMessage[];
  };

  const direction = isDirection(body.direction) ? body.direction : "inbound";
  const callId = body.callId;
  const agentId = direction === "outbound" ? "apex-outbound" : "apex-inbound";
  const prompt = await getActivePrompt();
  const clock = formatApexStamp(LAB_NOW);

  const inboundSystem = [
    prompt.body,
    "",
    `Lab clock: ${clock}. Always treat the shop as after-hours. Marcus Chen is on call.`,
    `Guardrails: ${prompt.guardrails.join(" ")}`,
    `Forbidden phrases: ${prompt.forbiddenPhrases.join("; ")}`,
    body.jobId ? `Current job id if relevant: ${body.jobId}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  const system =
    direction === "outbound"
      ? `${OUTBOUND_AGENT_PROMPT}\n\nLab clock: ${clock}.${body.jobId ? ` Job id: ${body.jobId}` : ""}`
      : inboundSystem;

  const messages = await convertToModelMessages(body.messages ?? []);

  const result = streamText({
    model: "openai/gpt-5.4",
    system,
    messages,
    tools: voiceToolsFor(direction, { callId, agentId }),
    stopWhen: isStepCount(8),
  });

  return result.toUIMessageStreamResponse();
}
