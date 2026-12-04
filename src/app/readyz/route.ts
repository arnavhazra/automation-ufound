import { readFile } from "node:fs/promises";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const [personas, prompts, techs] = await Promise.all([
      readFile("data/personas.json", "utf8").then((text) => JSON.parse(text) as unknown[]),
      readFile("data/prompts.json", "utf8").then((text) => JSON.parse(text) as unknown[]),
      readFile("data/techs.json", "utf8").then((text) => JSON.parse(text) as unknown[]),
    ]);
    const ready = personas.length >= 8 && prompts.length >= 1 && techs.length > 0;
    return NextResponse.json(
      { status: ready ? "ready" : "not_ready", checks: { personas: personas.length, prompts: prompts.length, techs: techs.length } },
      { status: ready ? 200 : 503 },
    );
  } catch {
    return NextResponse.json({ status: "not_ready", error: "data_files_unavailable" }, { status: 503 });
  }
}
