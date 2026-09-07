import { NextResponse } from "next/server";

import { PERSONAS, runGauntlet } from "@/lib/evals";
import { labClock, publicPersona, publicPromptRef } from "@/lib/evals/public";
import { getActivePrompt } from "@/lib/store";
import type { TranscriptTurn } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const prompt = await getActivePrompt();
  return NextResponse.json({
    ok: true,
    clock: labClock(),
    prompt: publicPromptRef(prompt),
    personas: PERSONAS.map(publicPersona),
  });
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as {
    personaId?: string;
    transcript?: TranscriptTurn[];
  };

  if (body.personaId && !PERSONAS.some((persona) => persona.id === body.personaId)) {
    return NextResponse.json(
      { ok: false, error: `Unknown persona: ${body.personaId}` },
      { status: 404 },
    );
  }

  const prompt = await getActivePrompt();
  const run = runGauntlet(prompt, {
    personaId: body.personaId,
    transcript: body.transcript,
  });
  return NextResponse.json({
    ok: true,
    prompt: publicPromptRef(prompt),
    run,
  });
}
