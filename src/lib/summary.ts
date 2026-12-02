import type { Message } from "./types";

/** One line per message for the summarizer: polls and cards get their real content. */
export function describeForSummary(m: Pick<Message, "kind" | "body" | "data">): string {
  const d = (m.data ?? {}) as Record<string, unknown>;
  if (m.kind === "poll") return `poll: ${d.question ?? m.body} (${((d.options as string[]) ?? []).join(" / ")})`;
  if (m.kind === "feedback") return `asked for feedback on ${d.url ?? ""}: ${m.body}`;
  if (m.kind === "ship") return `shipped: ${m.body}`;
  if (m.kind === "prompt") return `shared a prompt: ${m.body}`;
  return m.body;
}

