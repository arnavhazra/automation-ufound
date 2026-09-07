import { NextResponse } from "next/server";

import { DUAL_AGENT_SCENARIO } from "@/lib/theater/dual-agent";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({
    ok: true,
    scenario: DUAL_AGENT_SCENARIO,
    note: "Scripted dual-agent walkthrough. Tools hit /api/functions; speech is browser TTS. No API keys required.",
  });
}
