import countries from "./countries.json";

export interface Country {
  code: string;
  name: string;
  tz: string;
  zones: string[];
}

export const COUNTRIES = countries as Country[];
const byCode = new Map(COUNTRIES.map((c) => [c.code, c]));

export function getCountry(code: string | null | undefined) {
  return code ? byCode.get(code) ?? null : null;
}

/** Use the browser's zone if it belongs to the chosen country, else the country's main zone. */
export function pickTimezone(countryCode: string) {
  const c = getCountry(countryCode);
  if (!c) return null;
  try {
    const local = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (c.zones.includes(local)) return local;
  } catch {}
  return c.tz;
}

/** Best-guess country from the browser's timezone, for onboarding defaults. */
export function guessCountry() {
  try {
    const local = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return COUNTRIES.find((c) => c.zones.includes(local))?.code ?? "";
  } catch {
    return "";
  }
}

export function localTime(tz: string | null | undefined, now = new Date()) {
  if (!tz) return null;
  try {
    return new Intl.DateTimeFormat("en-US", {
      hour: "numeric",
      minute: "2-digit",
      timeZone: tz,
    }).format(now);
  } catch {
    return null;
  }
}

export function clock(iso: string) {
  return new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

export function withinHours(iso: string | null | undefined, hours: number) {
  if (!iso) return false;
  return Date.now() - new Date(iso).getTime() < hours * 3600_000;
}

export function formatMinutes(total: number) {
  const h = Math.floor(total / 60);
  const m = total % 60;
  return h ? `${h}h ${m}m` : `${m}m`;
}

export function countdown(ms: number) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const mm = String(Math.floor(s / 60)).padStart(2, "0");
  const ss = String(s % 60).padStart(2, "0");
  return `${mm}:${ss}`;
}

/** "now", "5m", "3h", "2d" */
export function ago(iso: string, now = Date.now()) {
  const s = Math.max(0, (now - new Date(iso).getTime()) / 1000);
  if (s < 60) return "now";
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  return `${Math.floor(s / 86400)}d`;
}
