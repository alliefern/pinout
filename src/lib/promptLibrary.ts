import type { PromptCategory } from "./types";

export const PROMPT_CATEGORIES: { id: PromptCategory; label: string }[] = [
  { id: "coding", label: "Coding" },
  { id: "writing", label: "Writing" },
  { id: "research", label: "Research" },
  { id: "design", label: "Image & design" },
  { id: "agents", label: "Agents & automation" },
  { id: "marketing", label: "Marketing" },
  { id: "data", label: "Data" },
  { id: "productivity", label: "Productivity" },
  { id: "other", label: "Other" },
];
export const CATEGORY_IDS = PROMPT_CATEGORIES.map((c) => c.id);
export const categoryLabel = (id: string) => PROMPT_CATEGORIES.find((c) => c.id === id)?.label ?? "Other";

/**
 * Fast, rule-based checks that run before (and regardless of) the AI review.
 * A prompt is text, so it can't carry a virus by itself; the real risks are
 * hidden characters, commands that download and run code, and stuffed payloads.
 * Returns a plain-language reason, or null when nothing tripped.
 */
export function ruleCheck(body: string): string | null {
  // zero-width, bidi overrides, invisible formatters and Unicode tag characters
  if (/[​-‏‪-‮⁠-⁤⁦-⁩﻿]|[\u{E0000}-\u{E007F}]/u.test(body)) {
    return "Contains hidden characters that could smuggle in instructions people can't see.";
  }
  if (/\b(curl|wget)\b[^\n|]*\|\s*(sudo\s+)?(ba|z|da)?sh\b/i.test(body) || /\b(iwr|irm|invoke-webrequest|invoke-restmethod)\b[^\n|]*\|\s*iex\b/i.test(body)) {
    return "Downloads and runs code from the internet in one step.";
  }
  if (/powershell[^\n]*\s-e(nc(odedcommand)?)?\s+[A-Za-z0-9+/=]{20,}/i.test(body)) return "Runs an encoded PowerShell command.";
  if (/\brm\s+-rf\s+(--no-preserve-root\s+)?(\/|~)(\s|$)/i.test(body)) return "Deletes everything on a machine.";
  if (/[A-Za-z0-9+/]{240,}={0,2}/.test(body)) return "Contains a long encoded blob that can't be read as plain text.";
  return null;
}

/** Best guess for demo mode, where there's no AI review. */
export function guessCategory(body: string): PromptCategory {
  const b = body.toLowerCase();
  if (/\b(code|function|bug|refactor|typescript|python|sql|api|regex)\b/.test(b)) return "coding";
  if (/\b(agent|workflow|automat|zapier|n8n|tool call|mcp)\b/.test(b)) return "agents";
  if (/\b(image|midjourney|logo|design|illustration|photo|render|style)\b/.test(b)) return "design";
  if (/\b(tweet|thread|launch|landing page|marketing|seo|ad copy|newsletter)\b/.test(b)) return "marketing";
  if (/\b(research|summari[sz]e|sources|paper|compare)\b/.test(b)) return "research";
  if (/\b(csv|spreadsheet|data|chart|analy[sz]e)\b/.test(b)) return "data";
  if (/\b(write|essay|story|edit|rewrite|tone)\b/.test(b)) return "writing";
  if (/\b(plan|schedule|todo|email|meeting|organi[sz]e)\b/.test(b)) return "productivity";
  return "other";
}

/** First line, trimmed, as a fallback title. */
export function fallbackTitle(body: string) {
  const line = body.replace(/\s+/g, " ").trim();
  return line.length > 60 ? line.slice(0, 57).trimEnd() + "..." : line || "Untitled prompt";
}
