import { tool, type Tool } from "ai";

import { labToolContext } from "../lab-context";
import {
  executeTool,
  inboundToolNames,
  outboundToolNames,
  toolArgSchemas,
  toolCatalog,
  type ToolName,
} from "../tools";
import type { CallDirection } from "../types";

type VoiceToolConfig = Parameters<typeof tool>[0];

function bindLabTool(
  name: ToolName,
  ctx: { callId?: string; agentId?: string },
  direction: CallDirection,
): Tool {
  const meta = toolCatalog.find((entry) => entry.name === name);
  const config = {
    description: meta?.description ?? name,
    inputSchema: toolArgSchemas[name],
    execute: async (input: unknown) =>
      executeTool(
        name,
        input,
        labToolContext({
          callId: ctx.callId,
          agentId: ctx.agentId,
          direction,
        }),
      ),
  };
  return tool(config as unknown as VoiceToolConfig);
}

export function voiceToolsFor(
  direction: CallDirection,
  ctx: { callId?: string; agentId?: string },
): Record<string, Tool> {
  const names: readonly ToolName[] =
    direction === "outbound" ? outboundToolNames : inboundToolNames;

  return Object.fromEntries(
    names.map((name) => [name, bindLabTool(name, ctx, direction)]),
  );
}
