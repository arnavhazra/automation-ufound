import { APEX, getOnCallTech } from "../apex/client-pack";
import { LAB_NOW } from "../clock";
import type { N8nFanoutPayload } from "../lab-types";
import type { StoreData } from "../types";

export function buildN8nFanout(store: StoreData): N8nFanoutPayload | null {
  const analyzed = store.webhooks.filter((row) => row.event === "call_analyzed").at(-1);
  if (!analyzed) return null;

  const job =
    store.jobs.find((row) => row.callId === analyzed.callId) ??
    store.jobs.find((row) =>
      analyzed.sideEffects.some((effect) => effect.jobId === row.id),
    ) ??
    store.jobs.at(-1) ??
    null;

  const tech = job?.techId
    ? store.techs.find((row) => row.id === job.techId)
    : getOnCallTech(LAB_NOW);

  return {
    source: "retell",
    event: analyzed.event,
    call_id: analyzed.callId,
    idempotency_key: analyzed.idempotencyKey,
    duplicate: analyzed.duplicate,
    job,
    actions: analyzed.sideEffects,
    outbound: job
      ? {
          type: "create_outbound_call",
          agent: "apex-outbound",
          to_number: tech?.phone ?? APEX.outboundNumber,
          to_name: tech?.name ?? "on-call",
          job_id: job.id,
        }
      : null,
  };
}
