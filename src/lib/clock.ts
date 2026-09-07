export const APEX_TIME_ZONE = "America/Chicago";

/** Saturday 5 Sep 2026, 9:14pm CDT — after hours, Marcus on call. */
export const LAB_NOW = new Date("2026-09-05T21:14:00-05:00");

const BUSINESS_OPEN_HOUR = 7;
const BUSINESS_CLOSE_HOUR = 18;

function chicagoParts(now: Date): { weekday: string; hour: number } {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: APEX_TIME_ZONE,
    weekday: "short",
    hour: "numeric",
    hourCycle: "h23",
  }).formatToParts(now);

  const weekday = parts.find((part) => part.type === "weekday")?.value ?? "Sun";
  const hour = Number(parts.find((part) => part.type === "hour")?.value ?? "0");
  return { weekday, hour };
}

export function isAfterHours(now: Date = new Date()): boolean {
  const { weekday, hour } = chicagoParts(now);
  if (weekday === "Sun") return true;
  return hour < BUSINESS_OPEN_HOUR || hour >= BUSINESS_CLOSE_HOUR;
}

export function formatApexStamp(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: APEX_TIME_ZONE,
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(now);
}
