import { NextResponse } from "next/server";

import { labToolContext } from "@/lib/lab-context";
import { parseFunctionArgs } from "@/lib/retell/ingest";
import { executeTool, ToolNotFoundError, toolCatalog } from "@/lib/tools";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({
    ok: true,
    tools: toolCatalog,
  });
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const parsed = parseFunctionArgs(body);
  if (!parsed.name) {
    return NextResponse.json(
      { ok: false, error: "Missing tool name. POST /api/functions/{name}." },
      { status: 400 },
    );
  }

  try {
    const catalogEntry = toolCatalog.find((entry) => entry.name === parsed.name);
    const result = await executeTool(
      parsed.name,
      parsed.args,
      labToolContext({
        callId: parsed.callId,
        agentId: parsed.agentId,
        direction: catalogEntry?.direction,
      }),
    );
    const status = result.ok ? 200 : 400;
    return NextResponse.json(result, { status });
  } catch (error) {
    if (error instanceof ToolNotFoundError) {
      return NextResponse.json(
        { ok: false, error: error.message },
        { status: 404 },
      );
    }
    throw error;
  }
}
