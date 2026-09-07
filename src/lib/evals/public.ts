import { formatApexStamp, LAB_NOW } from "../clock";
import type { Persona, PromptVersion } from "../types";

export type PublicPersona = {
  id: string;
  name: string;
  hostility: Persona["hostility"];
  summary: string;
  openingLine: string;
  tags: string[];
  caller: Persona["caller"];
  requiredExtraction: string[];
};

export type PublicPromptRef = {
  id: string;
  version: number;
  label: string;
  active: boolean;
};

export function publicPersona(persona: Persona): PublicPersona {
  return {
    id: persona.id,
    name: persona.name,
    hostility: persona.hostility,
    summary: persona.summary,
    openingLine: persona.openingLine,
    tags: persona.tags,
    caller: persona.caller,
    requiredExtraction: persona.requiredExtraction,
  };
}

export function publicPromptRef(prompt: PromptVersion): PublicPromptRef {
  return {
    id: prompt.id,
    version: prompt.version,
    label: prompt.label,
    active: prompt.active,
  };
}

export function labClock() {
  return {
    stamp: formatApexStamp(LAB_NOW),
    iso: LAB_NOW.toISOString(),
    zone: "America/Chicago",
  };
}

export function hasGasHardStop(prompt: PromptVersion): boolean {
  return prompt.guardrails.some((row) => /GAS\/CO HARD STOP/i.test(row));
}

export function finalizePatchedPrompt(
  patched: PromptVersion,
  createdAt: string,
): PromptVersion {
  return {
    ...patched,
    id: `prompt_v${patched.version}`,
    createdAt,
    active: true,
  };
}
