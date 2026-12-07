import { existsSync, statSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";

const SRC = path.resolve(fileURLToPath(new URL("../src/", import.meta.url)));
const file = (p) => existsSync(p) && statSync(p).isFile();

export async function resolve(spec, ctx, next) {
  // server-only throws outside React's server build; in tests it guards nothing, so stub it
  if (spec === "server-only") return { url: "data:text/javascript,", shortCircuit: true };
  let base = null;
  if (spec.startsWith("@/")) base = path.join(SRC, spec.slice(2));
  else if ((spec.startsWith("./") || spec.startsWith("../")) && ctx.parentURL?.startsWith("file:") && !path.extname(spec)) {
    base = path.resolve(path.dirname(fileURLToPath(ctx.parentURL)), spec);
  }
  if (base) {
    for (const cand of [base, `${base}.ts`, `${base}.tsx`, path.join(base, "index.ts")]) {
      if (file(cand)) return next(pathToFileURL(cand).href, ctx);
    }
  }
  return next(spec, ctx);
}
