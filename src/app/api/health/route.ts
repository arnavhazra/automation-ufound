import { NextResponse } from "next/server";
import { corsHeaders } from "@/lib/http";

export const dynamic = "force-dynamic";

export function OPTIONS(request: Request) {
  return new NextResponse(null, { status: 204, headers: corsHeaders(request.headers.get("origin")) });
}

export function GET(request: Request) {
  return NextResponse.json(
    { status: "ok", service: "gauntlet-voice-lab", version: "1.0.0" },
    { status: 200, headers: corsHeaders(request.headers.get("origin")) },
  );
}
