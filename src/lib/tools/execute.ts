import { ZodError } from "zod";

import type { ToolContext } from "../types";
import { isToolName, type ToolName } from "./catalog";
import {
  bookJob,
  checkAvailability,
  checkServiceArea,
  classifyEmergency,
  endCall,
  getKnowledge,
  lookupCustomer,
  warmTransfer,
} from "./inbound";
import {
  briefJob,
  confirmEta,
  getOnCallTechTool,
  pageOwner,
} from "./outbound";

const handlers: Record<
  ToolName,
  (args: unknown, ctx: ToolContext) => Promise<unknown>
> = {
  lookup_customer: lookupCustomer,
  check_service_area: checkServiceArea,
  classify_emergency: classifyEmergency,
  check_availability: checkAvailability,
  book_job: bookJob,
  get_knowledge: getKnowledge,
  warm_transfer: warmTransfer,
  end_call: endCall,
  get_on_call_tech: getOnCallTechTool,
  brief_job: briefJob,
  confirm_eta: confirmEta,
  page_owner: pageOwner,
};

export class ToolNotFoundError extends Error {
  constructor(public readonly tool: string) {
    super(`Unknown tool: ${tool}`);
    this.name = "ToolNotFoundError";
  }
}

export async function executeTool(
  name: string,
  args: unknown,
  ctx: ToolContext = {},
): Promise<{ ok: true; tool: ToolName; result: unknown } | { ok: false; tool: string; error: string }> {
  if (!isToolName(name)) {
    throw new ToolNotFoundError(name);
  }

  try {
    const result = await handlers[name](args ?? {}, ctx);
    return { ok: true, tool: name, result };
  } catch (error) {
    if (error instanceof ZodError) {
      return {
        ok: false,
        tool: name,
        error: error.issues.map((issue) => issue.message).join("; "),
      };
    }
    return {
      ok: false,
      tool: name,
      error: error instanceof Error ? error.message : "Tool failed",
    };
  }
}

export { inboundToolNames, outboundToolNames, toolCatalog } from "./catalog";
