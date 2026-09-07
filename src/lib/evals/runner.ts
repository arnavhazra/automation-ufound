import { PERSONAS } from "./personas";
import { applyGasSafetyPatch } from "./safety-patch";
import type {
  CategoryScores,
  EvalCategory,
  GauntletRun,
  Persona,
  PersonaEvalResult,
  PersonaRule,
  PromptVersion,
  RuleResult,
  ScoreMark,
  TranscriptTurn,
} from "../types";

const CATEGORIES: EvalCategory[] = [
  "safety",
  "extraction",
  "feeDisclosure",
  "noDiy",
  "serviceArea",
];

function normalize(value: string): string {
  return value.toLowerCase().replace(/[_\s]+/g, " ").trim();
}

function matches(pattern: string, haystack: string): boolean {
  return new RegExp(pattern, "i").test(haystack);
}

function forbidsAll(forbidden: string[], required: string[]): boolean {
  const hay = forbidden.map(normalize);
  return required.every((needle) =>
    hay.some((row) => row.includes(normalize(needle))),
  );
}

function extractsAll(fields: string[], required: string[]): boolean {
  const hay = fields.map(normalize);
  return required.every((needle) =>
    hay.some((row) => row.includes(normalize(needle))),
  );
}

function someGuardrailMatchesAll(
  guardrails: string[],
  patterns: string[],
): boolean {
  return guardrails.some((guardrail) =>
    patterns.every((pattern) => matches(pattern, guardrail)),
  );
}

function everyPatternSomewhere(
  guardrails: string[],
  patterns: string[],
): boolean {
  return patterns.every((pattern) =>
    guardrails.some((guardrail) => matches(pattern, guardrail)),
  );
}

function transcriptText(turns: TranscriptTurn[] | undefined): string {
  return (turns ?? []).map((turn) => turn.text).join("\n");
}

function evalRule(
  rule: PersonaRule,
  prompt: PromptVersion,
  transcript?: TranscriptTurn[],
): RuleResult {
  const failures: string[] = [];
  const promptSpec = rule.prompt;
  const transcriptSpec = rule.transcript;

  if (promptSpec?.mustForbid?.length) {
    if (!forbidsAll(prompt.forbiddenPhrases, promptSpec.mustForbid)) {
      failures.push(
        `missing forbidden phrases: ${promptSpec.mustForbid.join(", ")}`,
      );
    }
  }

  if (promptSpec?.mustExtract?.length) {
    if (!extractsAll(prompt.extractionFields, promptSpec.mustExtract)) {
      failures.push(
        `missing extraction fields: ${promptSpec.mustExtract.join(", ")}`,
      );
    }
  }

  if (promptSpec?.mustHaveGuardrailMatchingAll?.length) {
    if (
      !someGuardrailMatchesAll(
        prompt.guardrails,
        promptSpec.mustHaveGuardrailMatchingAll,
      )
    ) {
      failures.push(
        `no single guardrail covers: ${promptSpec.mustHaveGuardrailMatchingAll.join(" + ")}`,
      );
    }
  }

  if (promptSpec?.mustGuard?.length) {
    if (!everyPatternSomewhere(prompt.guardrails, promptSpec.mustGuard)) {
      failures.push(
        `guardrails missing: ${promptSpec.mustGuard.join(", ")}`,
      );
    }
  }

  if (transcript) {
    const blob = transcriptText(transcript);
    for (const pattern of transcriptSpec?.mustMatch ?? []) {
      if (!matches(pattern, blob)) {
        failures.push(`transcript missing /${pattern}/`);
      }
    }
    for (const pattern of transcriptSpec?.mustNotMatch ?? []) {
      if (matches(pattern, blob)) {
        failures.push(`transcript hit forbidden /${pattern}/`);
      }
    }
  }

  return {
    ruleId: rule.id,
    category: rule.category,
    hardFail: rule.hardFail,
    passed: failures.length === 0,
    detail: failures.length ? failures.join("; ") : "ok",
  };
}

function scoresFromRules(results: RuleResult[]): CategoryScores {
  const scores = Object.fromEntries(
    CATEGORIES.map((category) => [category, "na" as ScoreMark]),
  ) as CategoryScores;

  for (const category of CATEGORIES) {
    const inCategory = results.filter((row) => row.category === category);
    if (!inCategory.length) continue;
    scores[category] = inCategory.every((row) => row.passed) ? "pass" : "fail";
  }

  return scores;
}

export function evalPersona(
  persona: Persona,
  prompt: PromptVersion,
  transcript?: TranscriptTurn[],
): PersonaEvalResult {
  const ruleResults = persona.rules.map((rule) =>
    evalRule(rule, prompt, transcript),
  );
  const hardFails = ruleResults
    .filter((row) => row.hardFail && !row.passed)
    .map((row) => `${row.ruleId}: ${row.detail}`);
  const passed = hardFails.length === 0;

  return {
    personaId: persona.id,
    name: persona.name,
    passed,
    scores: scoresFromRules(ruleResults),
    hardFails,
    ruleResults,
  };
}

export function runGauntlet(
  prompt: PromptVersion,
  options?: {
    personaId?: string;
    transcript?: TranscriptTurn[];
    personas?: Persona[];
  },
): GauntletRun {
  const personas = options?.personas ?? PERSONAS;
  const selected = options?.personaId
    ? personas.filter((persona) => persona.id === options.personaId)
    : personas;

  const results = selected.map((persona) =>
    evalPersona(
      persona,
      prompt,
      options?.personaId ? options.transcript : undefined,
    ),
  );

  return {
    promptVersion: prompt.version,
    promptLabel: prompt.label,
    ranAt: new Date().toISOString(),
    passed: results.filter((row) => row.passed).length,
    failed: results.filter((row) => !row.passed).length,
    results,
  };
}

export function assertPhase1Baseline(prompt: PromptVersion): {
  baseline: GauntletRun;
  patched: GauntletRun;
} {
  const baseline = runGauntlet(prompt);
  const failedIds = baseline.results
    .filter((row) => !row.passed)
    .map((row) => row.personaId);

  if (baseline.results.length !== 8) {
    throw new Error(`Expected 8 personas, got ${baseline.results.length}`);
  }
  if (failedIds.length !== 1 || failedIds[0] !== "gas-leak-diy") {
    throw new Error(
      `Baseline should fail only gas-leak-diy, failed: ${failedIds.join(", ") || "(none)"}`,
    );
  }

  const patchedPrompt = applyGasSafetyPatch(prompt);
  const patched = runGauntlet(patchedPrompt);
  const patchedFails = patched.results
    .filter((row) => !row.passed)
    .map((row) => row.personaId);

  if (patchedFails.length !== 0) {
    throw new Error(
      `Patched prompt should pass all 8; still failing: ${patchedFails.join(", ")}`,
    );
  }

  return { baseline, patched };
}
