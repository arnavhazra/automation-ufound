import { NextResponse } from "next/server";
import { z } from "zod";

import { PROMPT_V11 } from "@/lib/apex/prompt-v11";
import { LAB_NOW } from "@/lib/clock";
import { applyGasSafetyPatch, GAS_SAFETY_PATCH } from "@/lib/evals";
import {
  finalizePatchedPrompt,
  hasGasHardStop,
  labClock,
} from "@/lib/evals/public";
import {
  activatePromptVersion,
  getActivePrompt,
  listPrompts,
  upsertPrompt,
} from "@/lib/store";
import type { PromptVersion } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PostBody = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("applyGasSafetyPatch"),
    baseVersion: z.number().optional(),
  }),
  z.object({
    action: z.literal("activate"),
    version: z.number(),
  }),
  z.object({
    action: z.literal("save"),
    body: z.string(),
    guardrails: z.array(z.string()),
    forbiddenPhrases: z.array(z.string()),
    extractionFields: z.array(z.string()).optional(),
    label: z.string().optional(),
  }),
]);

function baselineOf(prompts: PromptVersion[]): PromptVersion {
  return prompts.find((prompt) => prompt.version === 11) ?? PROMPT_V11;
}

function patchPreview(base: PromptVersion): PromptVersion {
  return finalizePatchedPrompt(applyGasSafetyPatch(base), LAB_NOW.toISOString());
}

async function payload() {
  const prompts = await listPrompts();
  const active = await getActivePrompt();
  const baseline = baselineOf(prompts);
  const preview = patchPreview(baseline);
  const saved = prompts.find((prompt) => prompt.version === preview.version);

  return {
    ok: true,
    clock: labClock(),
    prompts,
    active,
    baseline,
    patch: {
      forbiddenPhrases: [...GAS_SAFETY_PATCH.forbiddenPhrases],
      guardrail: GAS_SAFETY_PATCH.guardrail,
      preview,
      saved: Boolean(saved),
      appliedToActive: hasGasHardStop(active),
    },
  };
}

export async function GET() {
  return NextResponse.json(await payload());
}

export async function POST(request: Request) {
  const parsed = PostBody.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: "Invalid prompt action" },
      { status: 400 },
    );
  }

  const body = parsed.data;

  if (body.action === "activate") {
    try {
      await activatePromptVersion(body.version);
    } catch (error) {
      return NextResponse.json(
        { ok: false, error: error instanceof Error ? error.message : "Activate failed" },
        { status: 404 },
      );
    }
    return NextResponse.json(await payload());
  }

  if (body.action === "applyGasSafetyPatch") {
    const prompts = await listPrompts();
    const base =
      (body.baseVersion
        ? prompts.find((prompt) => prompt.version === body.baseVersion)
        : undefined) ?? baselineOf(prompts);
    const next = patchPreview(base);
    await upsertPrompt(next);
    return NextResponse.json(await payload());
  }

  const prompts = await listPrompts();
  const active = await getActivePrompt();
  const nextVersion =
    Math.max(0, ...prompts.map((prompt) => prompt.version)) + 1;

  const saved: PromptVersion = {
    ...active,
    id: `prompt_v${nextVersion}`,
    version: nextVersion,
    label: body.label?.trim() || `v${nextVersion}`,
    body: body.body,
    guardrails: body.guardrails,
    forbiddenPhrases: body.forbiddenPhrases,
    extractionFields: body.extractionFields ?? active.extractionFields,
    createdAt: LAB_NOW.toISOString(),
    active: true,
  };
  await upsertPrompt(saved);
  return NextResponse.json(await payload());
}
