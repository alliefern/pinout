"use client";

import { useState } from "react";
import { AppToolLayout } from "@/components/apps/AppToolLayout";
import { GenerateButton } from "@/components/apps/GenerateButton";
import { ResultCard } from "@/components/apps/ResultCard";
import { useCurrentApp } from "@/components/apps/AppContext";
import { appPost } from "@/lib/apps/client";
import { toPinoutError } from "@/lib/errors";
import { wallet } from "@/lib/wallet";
import { useToast } from "@/components/ui";

interface Result {
  id: string;
  image: string;
  label: string;
}

/** A single-job app built from the shared pieces: AppToolLayout, GenerateButton, ResultCard. */
export default function HelloWorkspace() {
  const { app } = useCurrentApp();
  const toast = useToast();
  const [name, setName] = useState("");
  const [running, setRunning] = useState(false);
  const [results, setResults] = useState<Result[]>([]);

  const generate = async () => {
    setRunning(true);
    try {
      // wallet.run hands us a fresh idempotency key; the route charges through withCredits()
      const r = await wallet.run(app.id, "card", (idem) => appPost<{ id: string; image: string }>("/api/apps/hello", { name, idem }));
      setResults((list) => [{ id: r.id, image: r.image, label: name || "Hello" }, ...list]);
    } catch (e) {
      toast(toPinoutError(e).message);
    } finally {
      setRunning(false);
    }
  };

  return (
    <AppToolLayout
      title={app.name}
      subtitle={app.tagline}
      inputs={
        <label className="block">
          <span className="micro mb-1.5 block">Name</span>
          <input
            className="field w-full text-[16px] sm:text-[14px]"
            value={name}
            maxLength={40}
            onChange={(e) => setName(e.target.value)}
            placeholder="Who's this card for?"
          />
        </label>
      }
      action={<GenerateButton cost={app.costs.card} running={running} onClick={generate} />}
      results={results.map((r) => (
        <ResultCard
          key={r.id}
          src={r.image}
          alt={`Hello card for ${r.label}`}
          filename={`hello-${r.id}.svg`}
          onDelete={() => setResults((list) => list.filter((x) => x.id !== r.id))}
        />
      ))}
    />
  );
}
