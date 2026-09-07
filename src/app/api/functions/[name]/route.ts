import { NextResponse } from "next/server";

import { labToolContext } from "@/lib/lab-context";
import { parseFunctionArgs } from "@/lib/retell/ingest";
import { executeTool, isToolName, ToolNotFoundError, toolCatalog } from "@/lib/tools";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ name: string }>;
};

export async function GET(_request: Request, context: RouteContext) {
  const { name } = await context.params;
  const tool = toolCatalog.find((entry) => entry.name === name);
  if (!tool || !isToolName(name)) {
    return NextResponse.json(
      { ok: false, error: `Unknown tool: ${name}` },
      { status: 404 },
    );
  }
  return NextResponse.json({
    ok: true,
    tool,
    hint: "POST Retell-shaped { name, call, args } to execute.",
  });
}

export async function POST(request: Request, context: RouteContext) {
  const { name } = await context.params;
  const body = await request.json().catch(() => ({}));
  const parsed = parseFunctionArgs(body);

  try {
    const catalogEntry = toolCatalog.find((entry) => entry.name === name);
    const result = await executeTool(
      name,
      parsed.args,
      labToolContext({
        callId: parsed.callId,
        agentId: parsed.agentId,
        direction: catalogEntry?.direction,
      }),
    );
    return NextResponse.json(result, { status: result.ok ? 200 : 400 });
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
