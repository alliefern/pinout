# Adding an app

An app is one folder, one registry line, its API routes and (optionally) a migration. If you find yourself editing the shell, the rail, the arcade or the wallet, stop: something belongs in the manifest instead.

1. **Copy the scaffold.** `cp -r src/apps/_template src/apps/<id>`. The id is permanent: it's in URLs (`/apps/<id>`), database rows and ledger entries. The display name lives only in the manifest's `name`, so renaming later is a one-line change.
2. **Fill in `manifest.ts`.** Name, one-line tagline, shelf, icon (add new ones to `src/components/Icons.tsx` in the same 16px, 1.5px style), `status`, `access` and `costs`. Start at `status: "dev"`: it shows on local dev and Vercel previews and never in production. `soon` is a locked arcade tile with no rail button. `beta` and `live` are in the rail.
3. **Register it.** Add one line to `APPS` in `src/apps/registry.ts`.
4. **Build the workspace.** `Workspace.tsx` is the page at `/apps/<id>/...` (read the sub-path from `useCurrentApp().rest`). Single-job apps use `AppToolLayout`, `GenerateButton` and `ResultCard` from `src/components/apps/`. Add a `Sidebar` to the manifest only if the app needs a contextual sidebar; the shell puts it in the left column and in the mobile drawer for you.
5. **Add the API route** under `src/app/api/apps/<id>/`. Get the user with `getRequestUser(req)` and call the browser side with `appPost()`. Call AI only through the adapters in `src/lib/ai/providers/`, never a vendor SDK directly.
6. **Prices.** The manifest's `costs` are for display. The real price is a row in `credit_costs` (add it in your migration, or in the SQL editor), which the server looks up itself. Never take an amount from the client.
7. **Charge for it.** In the browser, wrap the call in `wallet.run(appId, action, (idem) => appPost(url, { ...body, idem }))`. In the route, do all the paid work inside `withCredits({ user, appId, action, idem }, async (charge) => ...)` from `src/lib/wallet/server.ts`. It charges first, refunds automatically if your code throws, and refuses a repeated `idem` so a double click can't run twice. Throw `PinoutError` codes (`generation_failed`, `daily_cap`, ...) and return `errorResponse(e)` from the catch. The hello route is the smallest working example.
8. **Tile.** `node scripts/app-tiles.mjs` draws a placeholder `public/apps/<id>/tile.webp` from your manifest's icon. Replace it with real art whenever.

Presence comes free: while someone is in your app they stay on their room's roster with an "in <name>" label, because the shell sends the app id along with their presence.

**What the `hello` app proved:** it was added with its own folder, one registry line and `src/app/api/apps/hello/route.ts`. Nothing in the shell, rail or arcade changed.
