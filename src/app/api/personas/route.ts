import { NextResponse } from "next/server";

import { PERSONAS } from "@/lib/evals";
import { labClock, publicPersona } from "@/lib/evals/public";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({
    ok: true,
    clock: labClock(),
    personas: PERSONAS.map(publicPersona),
  });
}
