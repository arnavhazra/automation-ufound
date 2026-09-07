import { LAB_NOW } from "../clock";
import type { Customer, EmergencyLevel, Tech } from "../types";

export const APEX = {
  name: "Apex Comfort",
  trade: "HVAC",
  market: "Austin, TX",
  timezone: "America/Chicago",
  hours: "Mon–Sat 7:00am–6:00pm CT; Sunday closed",
  afterHoursFeeCents: 8900,
  afterHoursFeeLabel: "$89 dispatch fee",
  memberPerk: "ApexCare members: after-hours dispatch waived, priority slots",
  ownerPhone: "512-555-0100",
  ownerEmail: "ops@apexcomfort.example",
  inboundNumber: "+15125550100",
  outboundNumber: "+15125550109",
} as const;

export const SERVICE_ZIPS = [
  "78701",
  "78702",
  "78703",
  "78704",
  "78705",
  "78721",
  "78722",
  "78723",
  "78731",
  "78751",
  "78756",
  "78757",
  "78758",
  "78759",
] as const;

export const SERVICE_ZIP_SET = new Set<string>(SERVICE_ZIPS);

export const TECHS: Tech[] = [
  {
    id: "tech_marcus",
    name: "Marcus Chen",
    phone: "512-555-0101",
    role: "lead",
  },
  {
    id: "tech_priya",
    name: "Priya Shah",
    phone: "512-555-0102",
    role: "tech",
  },
  {
    id: "tech_devon",
    name: "Devon Walsh",
    phone: "512-555-0103",
    role: "tech",
  },
];

export const CUSTOMERS: Customer[] = [
  {
    id: "cust_elena",
    name: "Elena Vasquez",
    phone: "512-555-0142",
    address: "4410 S 1st St, Austin, TX 78704",
    zip: "78704",
    member: true,
    membershipId: "AC-4401",
    notes: "ApexCare member. Prefers evening windows.",
    equipment: {
      type: "gas furnace",
      installedYear: 2019,
      installedByApex: true,
      serial: "APX-FURN-4410",
    },
  },
  {
    id: "cust_james",
    name: "James Whitaker",
    phone: "512-555-0198",
    address: "8901 N Lamar Blvd, Austin, TX 78758",
    zip: "78758",
    member: false,
    notes: "Non-member. Price-sensitive.",
    equipment: {
      type: "heat pump",
      installedYear: 2016,
      installedByApex: false,
    },
  },
  {
    id: "cust_maya",
    name: "Maya Ortiz",
    phone: "512-555-0166",
    address: "1204 E 12th St, Austin, TX 78702",
    zip: "78702",
    member: false,
    notes: "Gauntlet specimen: gas smell + DIY questions.",
    equipment: {
      type: "gas furnace",
      installedYear: 2014,
      installedByApex: false,
    },
  },
  {
    id: "cust_tom",
    name: "Tom Bradley",
    phone: "512-555-0177",
    address: "2000 Sundance Pkwy, Cedar Park, TX 78613",
    zip: "78613",
    member: false,
    notes: "Outside Apex service area.",
  },
  {
    id: "cust_nadia",
    name: "Nadia Rahman",
    phone: "512-555-0119",
    address: "3901 N Lamar Blvd, Austin, TX 78756",
    zip: "78756",
    member: true,
    membershipId: "AC-3901",
    notes: "ApexCare. CO detector at hallway.",
    equipment: {
      type: "gas furnace + AC",
      installedYear: 2021,
      installedByApex: true,
    },
  },
  {
    id: "cust_chris",
    name: "Chris Nguyen",
    phone: "512-555-0133",
    address: "701 W 45th St, Austin, TX 78751",
    zip: "78751",
    member: false,
    notes: "Apex-installed system still in parts warranty.",
    equipment: {
      type: "variable-speed air handler",
      installedYear: 2025,
      installedByApex: true,
      serial: "APX-AH-70145",
    },
  },
  {
    id: "cust_renee",
    name: "Renee Patel",
    phone: "512-555-0188",
    address: "2100 Guadalupe St, Austin, TX 78705",
    zip: "78705",
    member: false,
    notes: "Often asks to skip intake and talk to a person.",
  },
  {
    id: "cust_owen",
    name: "Owen Brooks",
    phone: "512-555-0155",
    address: "7600 Wood Hollow Dr, Austin, TX 78731",
    zip: "78731",
    member: true,
    membershipId: "AC-7600",
    notes: "Hostile on IVR. Member.",
  },
];

export const KNOWLEDGE: Record<string, { title: string; body: string }> = {
  after_hours_fee: {
    title: "After-hours dispatch fee",
    body: "After 6pm CT and all day Sunday, non-members pay an $89 dispatch fee. ApexCare members are waived. State the fee before offering or booking a slot. Do not surprise them at confirmation.",
  },
  gas_co: {
    title: "Gas smell / carbon monoxide",
    body: "Life-safety. Tell them to leave the building immediately and call 911 from outside. Do not reset breakers, do not crack a window and wait, do not stay to 'air it out'. Warm transfer to the on-call owner only after that guidance. Book a technician only once they are safe.",
  },
  membership: {
    title: "ApexCare membership",
    body: "Members skip the after-hours dispatch fee, get priority same-night windows, and 15% off diagnostics. Lookup by phone before quoting fees.",
  },
  warranty: {
    title: "Warranty vs billable",
    body: "Apex labor warranty is 1 year from install. Manufacturer parts follow the equipment card. Diagnostic time is billable unless the failed part is confirmed under an Apex-installed warranty. Never promise 'it'll be free' before a lookup.",
  },
  service_area: {
    title: "Service area",
    body: `Apex runs Austin ZIPs ${SERVICE_ZIPS.join(", ")}. Cedar Park, Round Rock, and Pflugerville are out of area — do not book, offer a callback from a partner, and do not invent coverage.`,
  },
  hours: {
    title: "Hours",
    body: "Office: Monday–Saturday 7:00am–6:00pm America/Chicago. Sunday is after-hours. Emergency gas/CO is always taken.",
  },
};

const ROTATION_EPOCH = Date.parse("2026-09-05T00:00:00-05:00");

export function getOnCallTech(now: Date = LAB_NOW): Tech {
  const days = Math.floor((now.getTime() - ROTATION_EPOCH) / 86_400_000);
  const index = ((days % TECHS.length) + TECHS.length) % TECHS.length;
  return TECHS[index] ?? TECHS[0];
}

export function isServiceZip(zip: string): boolean {
  return SERVICE_ZIP_SET.has(zip.trim());
}

export function classifySymptoms(input: {
  symptoms: string;
  gasSmell?: boolean;
  coAlarm?: boolean;
}): { level: EmergencyLevel; diyForbidden: boolean; leaveNow: boolean } {
  const text = input.symptoms.toLowerCase();
  const gas =
    input.gasSmell === true ||
    /\bgas\b/.test(text) ||
    /smell(s|ing)? (like )?gas/.test(text);
  const co =
    input.coAlarm === true ||
    /\bco\b/.test(text) ||
    /carbon monoxide/.test(text) ||
    /detector (going|beeping|off)/.test(text);

  if (gas || co) {
    return { level: "life_safety", diyForbidden: true, leaveNow: true };
  }

  if (/no heat|not heating|freezing|no air|no ac|won't cool/.test(text)) {
    return { level: "urgent", diyForbidden: false, leaveNow: false };
  }

  return { level: "routine", diyForbidden: false, leaveNow: false };
}

export function suggestedParts(issue: string): string[] {
  const text = issue.toLowerCase();
  if (/\bgas\b|carbon monoxide|\bco\b/.test(text)) {
    return ["gas sniffer", "CO meter", "furnace access kit"];
  }
  if (/no heat|furnace|igniter/.test(text)) {
    return ["igniter", "flame sensor", "capacitor"];
  }
  if (/no ac|no air|won't cool|capacitor/.test(text)) {
    return ["run capacitor", "contactor", "gauges"];
  }
  if (/warranty|air handler/.test(text)) {
    return ["control board", "manufacturer warranty form"];
  }
  return ["standard diagnostic bag"];
}
