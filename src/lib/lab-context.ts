import { LAB_NOW } from "./clock";
import type { ToolContext } from "./types";

/** Lab clock is Saturday 5 Sep 2026, 9:14pm CT. Always pin tools to it. */
export function labToolContext(partial: ToolContext = {}): ToolContext {
  return { now: LAB_NOW, ...partial };
}

export function isLiveVoiceEnabled(): boolean {
  return Boolean(
    process.env.AI_GATEWAY_API_KEY || process.env.VERCEL_OIDC_TOKEN,
  );
}
