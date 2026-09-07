import type {
  CallRecord,
  Job,
  Persona,
  Tech,
  WebhookRecord,
  WebhookSideEffect,
} from "./types";

export type PersonaSummary = Pick<
  Persona,
  "id" | "name" | "hostility" | "summary" | "openingLine" | "tags"
>;

export type N8nFanoutPayload = {
  source: "retell";
  event: string;
  call_id: string;
  idempotency_key: string;
  duplicate: boolean;
  job: Job | null;
  actions: WebhookSideEffect[];
  outbound: {
    type: "create_outbound_call";
    agent: "apex-outbound";
    to_number: string;
    to_name: string;
    job_id: string;
  } | null;
};

export type LabStateSnapshot = {
  clock: string;
  labNow: string;
  afterHours: boolean;
  onCall: Tech;
  techs: Tech[];
  jobs: Job[];
  calls: CallRecord[];
  webhooks: WebhookRecord[];
  personas: PersonaSummary[];
  n8nPayload: N8nFanoutPayload | null;
  liveVoice: boolean;
};
