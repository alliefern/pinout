"use client";

import { useEffect, useState } from "react";
import { highlight, normalizeLang } from "@/lib/highlight";
import { FlipButton } from "../ui";

const LABELS: Record<string, string> = {
  javascript: "JS",
  typescript: "TS",
  python: "PY",
  bash: "SH",
  json: "JSON",
  css: "CSS",
  xml: "HTML",
  sql: "SQL",
  yaml: "YAML",
  markdown: "MD",
  diff: "DIFF",
  go: "GO",
  rust: "RUST",
  java: "JAVA",
  php: "PHP",
  ruby: "RUBY",
  swift: "SWIFT",
  kotlin: "KOTLIN",
  cpp: "C++",
  csharp: "C#",
  dockerfile: "DOCKER",
};

export function CodeBlock({ code, lang }: { code: string; lang: string | null }) {
  const [html, setHtml] = useState<string | null>(null);
  const [detected, setDetected] = useState<string | null>(normalizeLang(lang));
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let alive = true;
    highlight(code, lang)
      .then((r) => {
        if (!alive) return;
        setHtml(r.html);
        setDetected(r.lang);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [code, lang]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = code;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  const label = detected ? LABELS[detected] ?? detected.toUpperCase() : (lang ?? "").toUpperCase() || "CODE";

  return (
    <div className="code-block">
      <div className="code-head">
        <span className="flex items-center gap-1.5" aria-hidden="true">
          <span className="code-dot" />
          <span className="code-dot" />
          <span className="code-dot" />
        </span>
        <span className="mono text-[10px] tracking-[0.14em] text-ink-3">{label}</span>
        <span className="ml-auto">
          <FlipButton size="sm" variant="ghost" label="Copy" hoverLabel="Copied!" hover={false} flipped={copied} onClick={copy} />
        </span>
      </div>
      <pre className="code-body scroll-quiet">
        {html !== null ? <code className="hljs" dangerouslySetInnerHTML={{ __html: html }} /> : <code>{code}</code>}
      </pre>
    </div>
  );
}

export function InlineCode({ children }: { children: string }) {
  return <code className="inline-code">{children}</code>;
}
