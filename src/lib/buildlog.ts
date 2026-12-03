import type { BuildLogEntry, Message } from "./types";

/** Interleave ships/feedback cards with check-ins, newest first. */
export function mergeBuildLog(messages: Message[], checkins: { id: string; note: string; created_at: string }[], limit: number): BuildLogEntry[] {
  const entries: BuildLogEntry[] = [
    ...messages.map((m) => ({ kind: m.kind as "ship" | "feedback", at: m.created_at, message: m })),
    ...checkins.map((c) => ({ kind: "checkin" as const, at: c.created_at, id: c.id, note: c.note })),
  ];
  return entries.sort((a, b) => b.at.localeCompare(a.at)).slice(0, limit);
}
