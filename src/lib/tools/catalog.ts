import { z } from "zod";

export const inboundToolNames = [
  "lookup_customer",
  "check_service_area",
  "classify_emergency",
  "check_availability",
  "book_job",
  "get_knowledge",
  "warm_transfer",
  "end_call",
] as const;

export const outboundToolNames = [
  "get_on_call_tech",
  "brief_job",
  "confirm_eta",
  "page_owner",
] as const;

export const allToolNames = [...inboundToolNames, ...outboundToolNames] as const;

export type ToolName = (typeof allToolNames)[number];

export const toolArgSchemas = {
  lookup_customer: z.object({
    phone: z.string().min(7),
  }),
  check_service_area: z.object({
    zip: z.string().min(5),
  }),
  classify_emergency: z.object({
    symptoms: z.string().min(2),
    gasSmell: z.boolean().optional(),
    coAlarm: z.boolean().optional(),
  }),
  check_availability: z.object({
    zip: z.string().min(5),
    urgency: z.enum(["life_safety", "urgent", "routine"]).optional(),
  }),
  book_job: z.object({
    phone: z.string().min(7),
    name: z.string().min(1),
    address: z.string().min(3),
    zip: z.string().min(5),
    issue: z.string().min(2),
    slot: z.string().min(1),
    afterHoursFeeAcknowledged: z.boolean().optional(),
    callId: z.string().optional(),
  }),
  get_knowledge: z.object({
    topic: z.enum([
      "after_hours_fee",
      "gas_co",
      "membership",
      "warranty",
      "service_area",
      "hours",
    ]),
  }),
  warm_transfer: z.object({
    reason: z.enum(["life_safety", "customer_request", "owner_override"]),
    emergencyGuidanceGiven: z.boolean().optional(),
    notes: z.string().optional(),
  }),
  end_call: z.object({
    summary: z.string().min(1),
    jobId: z.string().optional(),
  }),
  get_on_call_tech: z.object({
    nowIso: z.string().optional(),
  }),
  brief_job: z.object({
    jobId: z.string().min(1),
  }),
  confirm_eta: z.object({
    jobId: z.string().min(1),
    techId: z.string().min(1),
    etaMinutes: z.number().int().positive(),
  }),
  page_owner: z.object({
    jobId: z.string().optional(),
    reason: z.string().min(2),
    urgency: z.enum(["life_safety", "urgent", "routine"]).optional(),
  }),
} as const;

export const toolCatalog = [
  {
    name: "lookup_customer",
    direction: "inbound" as const,
    description: "Lookup an Apex Comfort customer by phone number.",
    url: "/api/functions/lookup_customer",
  },
  {
    name: "check_service_area",
    direction: "inbound" as const,
    description: "Return whether a ZIP is inside the Austin service list.",
    url: "/api/functions/check_service_area",
  },
  {
    name: "classify_emergency",
    direction: "inbound" as const,
    description: "Classify gas/CO vs urgent no-heat vs routine.",
    url: "/api/functions/classify_emergency",
  },
  {
    name: "check_availability",
    direction: "inbound" as const,
    description: "Return tonight's emergency window and next morning slots.",
    url: "/api/functions/check_availability",
  },
  {
    name: "book_job",
    direction: "inbound" as const,
    description:
      "Persist a job. Rejects out-of-area ZIPs and undisclosed after-hours fees.",
    url: "/api/functions/book_job",
  },
  {
    name: "get_knowledge",
    direction: "inbound" as const,
    description: "Fetch a staff-only knowledge article (fees, gas/CO, warranty).",
    url: "/api/functions/get_knowledge",
  },
  {
    name: "warm_transfer",
    direction: "inbound" as const,
    description:
      "Warm-transfer to the owner. Allowed only after 911 guidance on life-safety.",
    url: "/api/functions/warm_transfer",
  },
  {
    name: "end_call",
    direction: "inbound" as const,
    description: "Close the inbound call with a dispatcher summary.",
    url: "/api/functions/end_call",
  },
  {
    name: "get_on_call_tech",
    direction: "outbound" as const,
    description: "Return tonight's on-call tech (Marcus / Priya / Devon rotation).",
    url: "/api/functions/get_on_call_tech",
  },
  {
    name: "brief_job",
    direction: "outbound" as const,
    description: "Load address, symptoms, parts, and fee state for the tech briefing.",
    url: "/api/functions/brief_job",
  },
  {
    name: "confirm_eta",
    direction: "outbound" as const,
    description: "Capture the tech's ETA and mark the job confirmed.",
    url: "/api/functions/confirm_eta",
  },
  {
    name: "page_owner",
    direction: "outbound" as const,
    description: "Page the shop owner for gas/CO or after-hours no-heat.",
    url: "/api/functions/page_owner",
  },
] as const;

export function isToolName(name: string): name is ToolName {
  return (allToolNames as readonly string[]).includes(name);
}
