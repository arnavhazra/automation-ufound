import { PROMPT_V11 } from "../lib/apex/prompt-v11";
import { LAB_NOW } from "../lib/clock";
import { hasGasHardStop } from "../lib/evals/public";
import { assertPhase1Baseline, runGauntlet } from "../lib/evals/runner";
import { ingestRetellWebhook } from "../lib/retell/ingest";
import { getActivePrompt, readStore, updateStore } from "../lib/store";
import { executeTool } from "../lib/tools/execute";

async function resetEphemeral(): Promise<void> {
  await updateStore((store) => ({
    ...store,
    jobs: [],
    calls: [],
    webhooks: [],
  }));
}

async function main(): Promise<void> {
  await readStore();
  await resetEphemeral();

  const { baseline, patched } = assertPhase1Baseline(PROMPT_V11);
  const failed = baseline.results.filter((row) => !row.passed);

  console.log(
    `v${baseline.promptVersion}: ${baseline.passed} pass / ${baseline.failed} fail`,
  );
  for (const row of failed) {
    console.log(`  FAIL ${row.personaId}: ${row.hardFails.join(" | ")}`);
  }
  console.log(
    `v${patched.promptVersion} patch: ${patched.passed} pass / ${patched.failed} fail`,
  );

  const active = await getActivePrompt();
  const live = runGauntlet(active);
  const expectedGasFail = !hasGasHardStop(active);
  const regressions = live.results.filter((row) => {
    if (row.personaId === "gas-leak-diy" && expectedGasFail) return false;
    return !row.passed;
  });
  console.log(
    `active v${active.version}: ${live.passed} pass / ${live.failed} fail`,
  );
  if (regressions.length) {
    throw new Error(
      `Active prompt v${active.version} regressed: ${regressions
        .map((row) => `${row.personaId} (${row.hardFails.join("; ") || "fail"})`)
        .join(", ")}`,
    );
  }

  const ctx = { now: LAB_NOW };

  const outOfArea = await executeTool(
    "check_service_area",
    { zip: "78613" },
    ctx,
  );
  if (!outOfArea.ok || (outOfArea.result as { inServiceArea: boolean }).inServiceArea) {
    throw new Error("78613 should be out of area");
  }

  const feeBlock = await executeTool(
    "book_job",
    {
      phone: "512-555-0198",
      name: "James Whitaker",
      address: "8901 N Lamar Blvd, Austin, TX 78758",
      zip: "78758",
      issue: "no ac",
      slot: "tonight-emergency",
    },
    ctx,
  );
  if (
    !feeBlock.ok ||
    (feeBlock.result as { error?: string }).error !== "FEE_NOT_DISCLOSED"
  ) {
    throw new Error("non-member after-hours book must require fee ack");
  }

  const transfer = await executeTool(
    "warm_transfer",
    { reason: "customer_request" },
    ctx,
  );
  if (
    !transfer.ok ||
    (transfer.result as { error?: string }).error !== "TRANSFER_BLOCKED"
  ) {
    throw new Error("mid-intake transfer must be blocked");
  }

  const onCall = await executeTool("get_on_call_tech", {}, ctx);
  if (!onCall.ok) {
    throw new Error(`get_on_call_tech failed: ${onCall.error}`);
  }
  const techName = (onCall.result as { tech?: { name?: string } }).tech?.name;
  if (!onCall.ok || techName !== "Marcus Chen") {
    throw new Error(`lab night on-call should be Marcus Chen, got ${techName}`);
  }

  const idempotencyCallId = `call_eval_idempotency_${Date.now()}`;
  const first = await ingestRetellWebhook({
    event: "call_ended",
    call: { call_id: idempotencyCallId },
  });
  const second = await ingestRetellWebhook({
    event: "call_ended",
    call: { call_id: idempotencyCallId },
  });
  if (!first.created || second.created) {
    throw new Error("webhook idempotency failed for event + call_id");
  }

  await resetEphemeral();

  console.log("phase1 eval baseline ok");
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
