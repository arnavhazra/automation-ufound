import { APEX, getOnCallTech, suggestedParts } from "../apex/client-pack";
import { LAB_NOW } from "../clock";
import { readStore, updateStore } from "../store";
import type { ToolContext } from "../types";
import { toolArgSchemas } from "./catalog";

function nowFrom(ctx: ToolContext): Date {
  return ctx.now ?? LAB_NOW;
}

export async function getOnCallTechTool(
  args: unknown,
  ctx: ToolContext = {},
) {
  const parsed = toolArgSchemas.get_on_call_tech.parse(args);
  const now = parsed.nowIso ? new Date(parsed.nowIso) : nowFrom(ctx);
  const tech = getOnCallTech(now);
  return {
    tech,
    rotation: "Marcus Chen / Priya Shah / Devon Walsh",
    note: "Lab night 5 Sep 2026 pins Marcus as on-call.",
  };
}

export async function briefJob(args: unknown) {
  const { jobId } = toolArgSchemas.brief_job.parse(args);
  const store = await readStore();
  const job = store.jobs.find((row) => row.id === jobId);
  if (!job) {
    return { found: false, error: "JOB_NOT_FOUND", jobId };
  }

  const customer = job.customerId
    ? store.customers.find((row) => row.id === job.customerId)
    : undefined;

  await updateStore((current) => ({
    ...current,
    jobs: current.jobs.map((row) =>
      row.id === jobId
        ? { ...row, status: "briefed", updatedAt: new Date().toISOString() }
        : row,
    ),
  }));

  return {
    found: true,
    briefing: {
      jobId: job.id,
      customerName: job.customerName,
      address: job.address,
      zip: job.zip,
      issue: job.issue,
      emergencyLevel: job.emergencyLevel,
      member: job.member,
      afterHoursFeeCents: job.afterHoursFeeCents,
      slot: job.slot,
      parts: job.parts.length ? job.parts : suggestedParts(job.issue),
      equipment: customer?.equipment ?? null,
      talkTrack: `${job.customerName} at ${job.address}. ${job.issue}. ${
        job.member ? "ApexCare member, fee waived." : job.afterHoursFeeCents
          ? "$89 dispatch already disclosed."
          : "Standard diagnostic."
      } Bring ${ (job.parts.length ? job.parts : suggestedParts(job.issue)).join(", ") }.`,
    },
  };
}

export async function confirmEta(args: unknown) {
  const parsed = toolArgSchemas.confirm_eta.parse(args);
  const store = await updateStore((current) => {
    const job = current.jobs.find((row) => row.id === parsed.jobId);
    if (!job) return current;
    return {
      ...current,
      jobs: current.jobs.map((row) =>
        row.id === parsed.jobId
          ? {
              ...row,
              techId: parsed.techId,
              etaMinutes: parsed.etaMinutes,
              status: "tech_confirmed" as const,
              updatedAt: new Date().toISOString(),
            }
          : row,
      ),
    };
  });

  const job = store.jobs.find((row) => row.id === parsed.jobId);
  if (!job) {
    return { confirmed: false, error: "JOB_NOT_FOUND", jobId: parsed.jobId };
  }

  return {
    confirmed: true,
    jobId: job.id,
    techId: parsed.techId,
    etaMinutes: parsed.etaMinutes,
    status: job.status,
  };
}

export async function pageOwner(args: unknown) {
  const parsed = toolArgSchemas.page_owner.parse(args);
  return {
    paged: true,
    owner: { phone: APEX.ownerPhone, email: APEX.ownerEmail },
    reason: parsed.reason,
    urgency: parsed.urgency ?? "urgent",
    jobId: parsed.jobId ?? null,
    message: `Owner page queued to ${APEX.ownerPhone}.`,
  };
}
