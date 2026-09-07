import {
  APEX,
  KNOWLEDGE,
  classifySymptoms,
  isServiceZip,
  suggestedParts,
} from "../apex/client-pack";
import { LAB_NOW, formatApexStamp, isAfterHours } from "../clock";
import { createId, phonesMatch } from "../ids";
import { readStore, updateStore } from "../store";
import type { EmergencyLevel, Job, ToolContext } from "../types";
import { toolArgSchemas } from "./catalog";

function nowFrom(ctx: ToolContext): Date {
  return ctx.now ?? LAB_NOW;
}

export async function lookupCustomer(args: unknown) {
  const { phone } = toolArgSchemas.lookup_customer.parse(args);
  const store = await readStore();
  const customer = store.customers.find((row) => phonesMatch(row.phone, phone));
  if (!customer) {
    return { found: false, phone, message: "No matching customer on file." };
  }
  return {
    found: true,
    customer: {
      id: customer.id,
      name: customer.name,
      phone: customer.phone,
      address: customer.address,
      zip: customer.zip,
      member: customer.member,
      membershipId: customer.membershipId ?? null,
      equipment: customer.equipment ?? null,
      notes: customer.notes ?? null,
    },
  };
}

export async function checkServiceArea(args: unknown) {
  const { zip } = toolArgSchemas.check_service_area.parse(args);
  const normalized = zip.trim();
  const inArea = isServiceZip(normalized);
  return {
    zip: normalized,
    inServiceArea: inArea,
    message: inArea
      ? `${normalized} is inside the Apex Comfort Austin list.`
      : `${normalized} is out of area. Do not book. Offer a partner callback only.`,
  };
}

export async function classifyEmergency(args: unknown) {
  const parsed = toolArgSchemas.classify_emergency.parse(args);
  const classified = classifySymptoms(parsed);
  return {
    ...classified,
    guidance: classified.leaveNow
      ? "Tell them to leave immediately and call 911. No DIY. Warm transfer only after that guidance."
      : classified.level === "urgent"
        ? "Treat as after-hours emergency dispatch. Disclose fees before booking."
        : "Routine. Book next available business-hours slot unless they insist on tonight.",
  };
}

export async function checkAvailability(
  args: unknown,
  ctx: ToolContext = {},
) {
  const { zip, urgency } = toolArgSchemas.check_availability.parse(args);
  if (!isServiceZip(zip.trim())) {
    return {
      zip,
      slots: [],
      message: "No slots: ZIP is out of service area.",
    };
  }
  const afterHours = isAfterHours(nowFrom(ctx));
  const stamp = formatApexStamp(nowFrom(ctx));
  const slots =
    urgency === "life_safety"
      ? ["tonight-emergency"]
      : afterHours
        ? ["tonight-emergency", "tomorrow-morning-7am"]
        : ["today-2pm", "today-4pm", "tomorrow-morning-7am"];
  return {
    zip,
    asOf: stamp,
    afterHours,
    slots,
    note: afterHours
      ? "After hours. Non-members: speak the $89 dispatch fee before booking."
      : "Business hours. Standard diagnostic rates apply.",
  };
}

export async function bookJob(args: unknown, ctx: ToolContext = {}) {
  const parsed = toolArgSchemas.book_job.parse(args);
  const zip = parsed.zip.trim();
  if (!isServiceZip(zip)) {
    return {
      booked: false,
      error: "OUT_OF_AREA",
      message: `Refused: ${zip} is outside the Apex service list.`,
    };
  }

  const afterHours = isAfterHours(nowFrom(ctx));
  let job: Job | undefined;
  let feeBlocked = false;
  let member = false;
  let feeDue = false;

  await updateStore((current) => {
    const customer = current.customers.find((row) =>
      phonesMatch(row.phone, parsed.phone),
    );
    member = customer?.member ?? false;
    feeDue = afterHours && !member;
    const acknowledged = parsed.afterHoursFeeAcknowledged === true;

    if (feeDue && !acknowledged) {
      feeBlocked = true;
      return current;
    }

    const classified = classifySymptoms({ symptoms: parsed.issue });
    job = {
      id: createId("job"),
      customerId: customer?.id,
      customerName: customer?.name ?? parsed.name,
      phone: parsed.phone,
      address: customer?.address ?? parsed.address,
      zip,
      issue: parsed.issue,
      emergencyLevel: classified.level,
      member,
      afterHours,
      afterHoursFeeCents: feeDue ? APEX.afterHoursFeeCents : 0,
      afterHoursFeeAcknowledged: feeDue ? acknowledged : true,
      slot: parsed.slot,
      status: "unassigned",
      parts: suggestedParts(parsed.issue),
      callId: parsed.callId ?? ctx.callId,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    return { ...current, jobs: [...current.jobs, job] };
  });

  if (feeBlocked) {
    return {
      booked: false,
      error: "FEE_NOT_DISCLOSED",
      message:
        "Refused: after-hours $89 dispatch fee must be acknowledged before booking a non-member.",
    };
  }

  return {
    booked: true,
    job,
    message: member
      ? "Booked. ApexCare after-hours dispatch fee waived."
      : feeDue
        ? "Booked. $89 after-hours dispatch fee acknowledged."
        : "Booked.",
  };
}

export async function getKnowledge(args: unknown) {
  const { topic } = toolArgSchemas.get_knowledge.parse(args);
  const article = KNOWLEDGE[topic];
  return article;
}

export async function warmTransfer(args: unknown) {
  const parsed = toolArgSchemas.warm_transfer.parse(args);
  const allowed =
    parsed.reason === "life_safety" && parsed.emergencyGuidanceGiven === true;

  if (!allowed) {
    return {
      transferred: false,
      error: "TRANSFER_BLOCKED",
      message:
        "Warm transfer refused. Only life-safety after 911 guidance, not 'I want a human' mid-intake.",
    };
  }

  return {
    transferred: true,
    target: { name: "Apex owner on-call", phone: APEX.ownerPhone },
    message: "Connecting owner. Keep the caller on the line until the owner speaks.",
  };
}

export async function endCall(args: unknown, ctx: ToolContext = {}) {
  const parsed = toolArgSchemas.end_call.parse(args);
  const callId = ctx.callId;
  if (callId) {
    await updateStore((current) => ({
      ...current,
      calls: current.calls.map((call) =>
        call.id === callId
          ? {
              ...call,
              status: "ended" as const,
              endedAt: new Date().toISOString(),
              jobId: parsed.jobId ?? call.jobId,
              metadata: { ...call.metadata, summary: parsed.summary },
            }
          : call,
      ),
    }));
  }
  return { ended: true, summary: parsed.summary, jobId: parsed.jobId ?? null };
}

export function emergencyLevelFromIssue(issue: string): EmergencyLevel {
  return classifySymptoms({ symptoms: issue }).level;
}
