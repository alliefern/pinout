/**
 * True when the wallet's migration (0016) hasn't been run on this database yet:
 * PostgREST can't find the function or the table. The app then hides the wallet
 * instead of showing errors, and it switches itself on once the migration runs.
 */
export function notSetUp(e: { code?: string; message?: string } | null | undefined): boolean {
  if (!e) return false;
  return ["PGRST202", "PGRST205", "42883", "42P01"].includes(e.code ?? "") || /could not find the (function|table)/i.test(e.message ?? "");
}
