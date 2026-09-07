import { NextResponse } from "next/server";

import { isLiveVoiceEnabled } from "@/lib/lab-context";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const live = isLiveVoiceEnabled();
  return NextResponse.json({
    live,
    via: live
      ? process.env.AI_GATEWAY_API_KEY
        ? "AI_GATEWAY_API_KEY"
        : "VERCEL_OIDC_TOKEN"
      : null,
    fallback: "scenario-theater",
  });
}
