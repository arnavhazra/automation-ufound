import { NextResponse } from "next/server";

import { APEX, getOnCallTech } from "@/lib/apex/client-pack";
import { formatApexStamp, isAfterHours, LAB_NOW } from "@/lib/clock";
import { isLiveVoiceEnabled } from "@/lib/lab-context";
import type { LabStateSnapshot } from "@/lib/lab-types";
import { buildN8nFanout } from "@/lib/n8n/fanout";
import { readStore } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const store = await readStore();
  const onCall = getOnCallTech(LAB_NOW);

  const snapshot: LabStateSnapshot = {
    clock: formatApexStamp(LAB_NOW),
    labNow: LAB_NOW.toISOString(),
    afterHours: isAfterHours(LAB_NOW),
    onCall,
    techs: store.techs,
    jobs: store.jobs,
    calls: store.calls,
    webhooks: store.webhooks,
    personas: store.personas.map((persona) => ({
      id: persona.id,
      name: persona.name,
      hostility: persona.hostility,
      summary: persona.summary,
      openingLine: persona.openingLine,
      tags: persona.tags,
    })),
    n8nPayload: buildN8nFanout(store),
    liveVoice: isLiveVoiceEnabled(),
  };

  return NextResponse.json({
    ...snapshot,
    client: {
      name: APEX.name,
      trade: APEX.trade,
      market: APEX.market,
    },
  });
}
