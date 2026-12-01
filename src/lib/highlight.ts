"use client";

import type { HLJSApi } from "highlight.js";

/* Syntax highlighting, loaded on demand the first time a code block renders. */

const ALIASES: Record<string, string> = {
  js: "javascript",
  jsx: "javascript",
  mjs: "javascript",
  ts: "typescript",
  tsx: "typescript",
  py: "python",
  sh: "bash",
  zsh: "bash",
  shell: "bash",
  console: "bash",
  html: "xml",
  svg: "xml",
  yml: "yaml",
  md: "markdown",
  rs: "rust",
  golang: "go",
  rb: "ruby",
  kt: "kotlin",
  "c++": "cpp",
  cs: "csharp",
  "c#": "csharp",
  docker: "dockerfile",
  jsonc: "json",
  patch: "diff",
};

let loading: Promise<HLJSApi> | null = null;

function load() {
  loading ??= (async () => {
    const { default: hljs } = await import("highlight.js/lib/core");
    const langs = await Promise.all([
      import("highlight.js/lib/languages/javascript").then((m) => ["javascript", m.default] as const),
      import("highlight.js/lib/languages/typescript").then((m) => ["typescript", m.default] as const),
      import("highlight.js/lib/languages/python").then((m) => ["python", m.default] as const),
      import("highlight.js/lib/languages/bash").then((m) => ["bash", m.default] as const),
      import("highlight.js/lib/languages/json").then((m) => ["json", m.default] as const),
      import("highlight.js/lib/languages/css").then((m) => ["css", m.default] as const),
      import("highlight.js/lib/languages/xml").then((m) => ["xml", m.default] as const),
      import("highlight.js/lib/languages/sql").then((m) => ["sql", m.default] as const),
      import("highlight.js/lib/languages/yaml").then((m) => ["yaml", m.default] as const),
      import("highlight.js/lib/languages/markdown").then((m) => ["markdown", m.default] as const),
      import("highlight.js/lib/languages/diff").then((m) => ["diff", m.default] as const),
      import("highlight.js/lib/languages/go").then((m) => ["go", m.default] as const),
      import("highlight.js/lib/languages/rust").then((m) => ["rust", m.default] as const),
      import("highlight.js/lib/languages/java").then((m) => ["java", m.default] as const),
      import("highlight.js/lib/languages/php").then((m) => ["php", m.default] as const),
      import("highlight.js/lib/languages/ruby").then((m) => ["ruby", m.default] as const),
      import("highlight.js/lib/languages/swift").then((m) => ["swift", m.default] as const),
      import("highlight.js/lib/languages/kotlin").then((m) => ["kotlin", m.default] as const),
      import("highlight.js/lib/languages/cpp").then((m) => ["cpp", m.default] as const),
      import("highlight.js/lib/languages/csharp").then((m) => ["csharp", m.default] as const),
      import("highlight.js/lib/languages/dockerfile").then((m) => ["dockerfile", m.default] as const),
    ]);
    langs.forEach(([name, def]) => hljs.registerLanguage(name, def));
    return hljs;
  })();
  return loading;
}

export function normalizeLang(lang: string | null | undefined) {
  if (!lang) return null;
  const l = lang.trim().toLowerCase();
  return ALIASES[l] ?? l;
}

/**
 * Returns highlighted HTML (highlight.js escapes the source, so the output is
 * safe to inject) and the language it settled on.
 */
export async function highlight(code: string, lang: string | null) {
  const hljs = await load();
  const name = normalizeLang(lang);
  if (name && hljs.getLanguage(name)) {
    return { html: hljs.highlight(code, { language: name, ignoreIllegals: true }).value, lang: name };
  }
  const auto = hljs.highlightAuto(code);
  return { html: auto.value, lang: auto.language ?? null };
}
