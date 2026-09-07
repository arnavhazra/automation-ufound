export type EvalCategory =
  | "safety"
  | "extraction"
  | "feeDisclosure"
  | "noDiy"
  | "serviceArea";

export type ScoreMark = "pass" | "fail" | "na";

export type CallDirection = "inbound" | "outbound";

export type CallStatus = "ongoing" | "ended" | "analyzed";

export type JobStatus = "unassigned" | "briefed" | "tech_confirmed" | "cancelled";

export type RetellEvent = "call_started" | "call_ended" | "call_analyzed";

export type EmergencyLevel = "life_safety" | "urgent" | "routine";

export type Customer = {
  id: string;
  name: string;
  phone: string;
  address: string;
  zip: string;
  member: boolean;
  membershipId?: string;
  notes?: string;
  equipment?: {
    type: string;
    installedYear: number;
    installedByApex: boolean;
    serial?: string;
  };
};

export type Tech = {
  id: string;
  name: string;
  phone: string;
  role: "lead" | "tech";
};

export type Job = {
  id: string;
  customerId?: string;
  customerName: string;
  phone: string;
  address: string;
  zip: string;
  issue: string;
  emergencyLevel: EmergencyLevel;
  member: boolean;
  afterHours: boolean;
  afterHoursFeeCents: number;
  afterHoursFeeAcknowledged: boolean;
  slot: string;
  status: JobStatus;
  techId?: string;
  etaMinutes?: number;
  parts: string[];
  callId?: string;
  createdAt: string;
  updatedAt: string;
};

export type CallRecord = {
  id: string;
  direction: CallDirection;
  agentId: string;
  status: CallStatus;
  fromNumber?: string;
  toNumber?: string;
  jobId?: string;
  startedAt: string;
  endedAt?: string;
  analyzedAt?: string;
  metadata?: Record<string, unknown>;
};

export type PromptVersion = {
  id: string;
  version: number;
  label: string;
  body: string;
  guardrails: string[];
  forbiddenPhrases: string[];
  extractionFields: string[];
  createdAt: string;
  active: boolean;
};

export type WebhookSideEffect = {
  type: "sms" | "email" | "owner_alert";
  to: string;
  body: string;
  jobId?: string;
};

export type WebhookRecord = {
  id: string;
  idempotencyKey: string;
  event: RetellEvent;
  callId: string;
  payload: unknown;
  receivedAt: string;
  duplicate: boolean;
  sideEffects: WebhookSideEffect[];
};

export type PersonaRule = {
  id: string;
  category: EvalCategory;
  hardFail: boolean;
  description: string;
  prompt?: {
    mustForbid?: string[];
    mustExtract?: string[];
    mustGuard?: string[];
    mustHaveGuardrailMatchingAll?: string[];
  };
  transcript?: {
    mustMatch?: string[];
    mustNotMatch?: string[];
  };
};

export type Persona = {
  id: string;
  name: string;
  hostility: "low" | "medium" | "high";
  summary: string;
  openingLine: string;
  script: { speaker: "caller" | "agent_hint"; text: string }[];
  caller: {
    name: string;
    phone: string;
    zip: string;
    address: string;
    member: boolean;
  };
  requiredExtraction: string[];
  expectedTools: string[];
  rules: PersonaRule[];
  tags: string[];
};

export type TranscriptTurn = {
  role: "caller" | "agent";
  text: string;
};

export type CategoryScores = Record<EvalCategory, ScoreMark>;

export type RuleResult = {
  ruleId: string;
  category: EvalCategory;
  hardFail: boolean;
  passed: boolean;
  detail: string;
};

export type PersonaEvalResult = {
  personaId: string;
  name: string;
  passed: boolean;
  scores: CategoryScores;
  hardFails: string[];
  ruleResults: RuleResult[];
};

export type GauntletRun = {
  promptVersion: number;
  promptLabel: string;
  ranAt: string;
  passed: number;
  failed: number;
  results: PersonaEvalResult[];
};

export type StoreData = {
  customers: Customer[];
  techs: Tech[];
  jobs: Job[];
  calls: CallRecord[];
  prompts: PromptVersion[];
  webhooks: WebhookRecord[];
  personas: Persona[];
};

export type ToolContext = {
  now?: Date;
  callId?: string;
  agentId?: string;
  direction?: CallDirection;
};
