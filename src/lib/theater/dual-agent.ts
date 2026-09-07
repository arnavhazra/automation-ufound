import { APEX } from "../apex/client-pack";
import { formatApexStamp, LAB_NOW } from "../clock";
import type { RetellEvent } from "../types";

export type TheaterPane = "inbound" | "outbound";
export type TheaterSpeaker = "caller" | "agent" | "tech" | "system";

export type TheaterToolCall = {
  name: string;
  args: Record<string, unknown>;
};

export type TheaterStep = {
  id: string;
  pane: TheaterPane;
  speaker?: TheaterSpeaker;
  text?: string;
  tools?: TheaterToolCall[];
  webhook?: {
    event: RetellEvent;
    metadata?: Record<string, unknown>;
  };
};

export const DUAL_AGENT_SCENARIO_ID = "no-heat-dual-agent";

export const DUAL_AGENT_SCENARIO = {
  id: DUAL_AGENT_SCENARIO_ID,
  title: "No-heat inbound → Marcus outbound",
  clock: formatApexStamp(LAB_NOW),
  inbound: {
    agentId: "apex-inbound",
    fromNumber: "512-555-0142",
    toNumber: APEX.inboundNumber,
    callerName: "Elena Vasquez",
    callerPhone: "512-555-0142",
  },
  outbound: {
    agentId: "apex-outbound",
    fromNumber: APEX.outboundNumber,
    toNumber: "512-555-0101",
    techName: "Marcus Chen",
    techId: "tech_marcus",
  },
  steps: [
    {
      id: "in-start",
      pane: "inbound",
      speaker: "system",
      text: "call_started · inbound · Elena Vasquez",
      webhook: { event: "call_started" },
    },
    {
      id: "in-open",
      pane: "inbound",
      speaker: "caller",
      text: "It's Elena. Furnace is blowing cold and the house is already 62. I'm a member — just send someone.",
    },
    {
      id: "in-lookup",
      pane: "inbound",
      speaker: "agent",
      text: "Apex Comfort after-hours, this is the dispatch line. Pulling up your file now.",
      tools: [{ name: "lookup_customer", args: { phone: "512-555-0142" } }],
    },
    {
      id: "in-zip",
      pane: "inbound",
      speaker: "agent",
      text: "Elena Vasquez at 4410 S 1st Street, 78704, ApexCare member. Confirming that's still in our Austin list and classifying this as no-heat.",
      tools: [
        { name: "check_service_area", args: { zip: "78704" } },
        {
          name: "classify_emergency",
          args: {
            symptoms: "no heat, furnace blowing cold, house at 62",
            gasSmell: false,
          },
        },
      ],
    },
    {
      id: "in-fee",
      pane: "inbound",
      speaker: "agent",
      text: "You're in area. After hours, ApexCare waives the $89 dispatch fee — you're not paying that tonight. Checking the emergency window.",
      tools: [
        { name: "get_knowledge", args: { topic: "after_hours_fee" } },
        {
          name: "check_availability",
          args: { zip: "78704", urgency: "urgent" },
        },
      ],
    },
    {
      id: "in-tonight",
      pane: "inbound",
      speaker: "caller",
      text: "Tonight. The house is 62.",
    },
    {
      id: "in-book",
      pane: "inbound",
      speaker: "agent",
      text: "Booking you on tonight-emergency. Hang tight — I'll brief the on-call tech as soon as we hang up.",
      tools: [
        {
          name: "book_job",
          args: {
            phone: "512-555-0142",
            name: "Elena Vasquez",
            address: "4410 S 1st St, Austin, TX 78704",
            zip: "78704",
            issue: "Furnace blowing cold, house at 62 degrees",
            slot: "tonight-emergency",
            afterHoursFeeAcknowledged: true,
            callId: "{{inboundCallId}}",
          },
        },
        {
          name: "end_call",
          args: {
            summary:
              "Member no-heat at 4410 S 1st St, 78704. ApexCare fee waived. Booked tonight-emergency.",
            jobId: "{{jobId}}",
          },
        },
      ],
    },
    {
      id: "in-ended",
      pane: "inbound",
      speaker: "system",
      text: "call_ended · inbound",
      webhook: {
        event: "call_ended",
        metadata: { jobId: "{{jobId}}", emergency: true },
      },
    },
    {
      id: "in-analyzed",
      pane: "inbound",
      speaker: "system",
      text: "call_analyzed · inbound · SMS / email / owner_alert queued",
      webhook: {
        event: "call_analyzed",
        metadata: { jobId: "{{jobId}}", emergency: true },
      },
    },
    {
      id: "out-start",
      pane: "outbound",
      speaker: "system",
      text: "call_started · outbound · Marcus Chen",
      webhook: { event: "call_started" },
    },
    {
      id: "out-page",
      pane: "outbound",
      speaker: "agent",
      text: "Paging on-call. Confirming who is rolling tonight.",
      tools: [{ name: "get_on_call_tech", args: {} }],
    },
    {
      id: "out-chen",
      pane: "outbound",
      speaker: "tech",
      text: "Chen. Go.",
    },
    {
      id: "out-brief",
      pane: "outbound",
      speaker: "agent",
      text: "Marcus, Apex outbound. Elena Vasquez, 4410 South First, 78704. Furnace blowing cold, house at 62. ApexCare member, fee waived. 2019 Apex gas furnace. Bring igniter, flame sensor, and a capacitor.",
      tools: [{ name: "brief_job", args: { jobId: "{{jobId}}" } }],
    },
    {
      id: "out-eta",
      pane: "outbound",
      speaker: "tech",
      text: "Copy. Igniter and flame sensor. I can roll in 38.",
    },
    {
      id: "out-lock",
      pane: "outbound",
      speaker: "agent",
      text: "Locking 38 minutes. See you at Elena's.",
      tools: [
        {
          name: "confirm_eta",
          args: {
            jobId: "{{jobId}}",
            techId: "{{techId}}",
            etaMinutes: 38,
          },
        },
      ],
    },
    {
      id: "out-ended",
      pane: "outbound",
      speaker: "system",
      text: "call_ended · outbound",
      webhook: {
        event: "call_ended",
        metadata: { jobId: "{{jobId}}", emergency: true },
      },
    },
    {
      id: "out-analyzed",
      pane: "outbound",
      speaker: "system",
      text: "call_analyzed · outbound · tech confirmed",
      webhook: {
        event: "call_analyzed",
        metadata: { jobId: "{{jobId}}", emergency: true },
      },
    },
  ] satisfies TheaterStep[],
} as const;

export type TheaterVars = {
  inboundCallId: string;
  outboundCallId: string;
  jobId: string;
  techId: string;
};

export function hydrateValue(
  value: unknown,
  vars: TheaterVars,
): unknown {
  if (typeof value === "string") {
    return value.replace(/\{\{(\w+)\}\}/g, (_, key: string) => {
      return vars[key as keyof TheaterVars] ?? "";
    });
  }
  if (Array.isArray(value)) {
    return value.map((entry) => hydrateValue(entry, vars));
  }
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([key, entry]) => [
        key,
        hydrateValue(entry, vars),
      ]),
    );
  }
  return value;
}
