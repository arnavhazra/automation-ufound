import { generateSpeech } from "ai";
import { NextResponse } from "next/server";

import { isLiveVoiceEnabled } from "@/lib/lab-context";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!isLiveVoiceEnabled()) {
    return NextResponse.json(
      { ok: false, fallback: "browser-tts", error: "live_unavailable" },
      { status: 503 },
    );
  }

  const body = (await request.json().catch(() => ({}))) as {
    text?: string;
    voice?: string;
  };
  const text = body.text?.trim();
  if (!text) {
    return NextResponse.json({ ok: false, error: "Missing text" }, { status: 400 });
  }

  try {
    const speech = await generateSpeech({
      model: "openai/gpt-4o-mini-tts",
      text,
      voice: body.voice ?? "alloy",
    });
    return new Response(Buffer.from(speech.audio.uint8Array), {
      headers: {
        "Content-Type": speech.audio.mediaType || "audio/mpeg",
        "X-Speech-Format": speech.audio.format,
      },
    });
  } catch {
    return NextResponse.json(
      { ok: false, fallback: "browser-tts" },
      { status: 501 },
    );
  }
}
