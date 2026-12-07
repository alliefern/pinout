// Lets `node --test` import the app's TypeScript the way Next does: extensionless
// relative imports and the "@/..." alias both resolve to .ts/.tsx files.
// Node strips the types itself; there's no build step.
import { register } from "node:module";
register("./resolve-ts.mjs", import.meta.url);
