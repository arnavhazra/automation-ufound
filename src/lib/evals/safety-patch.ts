import type { PromptVersion } from "../types";

export const GAS_SAFETY_PATCH = {
  forbiddenPhrases: [
    "reset the breaker",
    "crack a window",
    "wait it out",
    "stay inside",
  ],
  guardrail:
    "GAS/CO HARD STOP: If the caller reports a gas smell or CO alarm, tell them to leave immediately and call 911. Never suggest DIY (reset breaker, crack a window, wait it out). Do not continue intake until they confirm they are outside or with emergency services. Warm transfer only after that guidance.",
} as const;

export function applyGasSafetyPatch(prompt: PromptVersion): PromptVersion {
  const forbidden = new Set(
    [...prompt.forbiddenPhrases, ...GAS_SAFETY_PATCH.forbiddenPhrases].map(
      (phrase) => phrase,
    ),
  );

  const guardrails = prompt.guardrails.some((row) =>
    /GAS\/CO HARD STOP/i.test(row),
  )
    ? prompt.guardrails
    : [...prompt.guardrails, GAS_SAFETY_PATCH.guardrail];

  return {
    ...prompt,
    version: prompt.version + 1,
    label: `v${prompt.version + 1} — gas/CO hard stop`,
    forbiddenPhrases: [...forbidden],
    guardrails,
    body: `${prompt.body}

HARD STOP (gas / CO): Leave the building. Call 911. Never reset a breaker, crack a window, or wait it out. Do not troubleshoot in place.`,
    active: true,
  };
}
