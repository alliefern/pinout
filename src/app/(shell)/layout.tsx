import { AppShell } from "@/components/shell/AppShell";

/**
 * Everything in this group shares one shell. Layouts persist across client
 * navigation, which is what keeps chat connected while someone is in an app.
 */
export default function ShellLayout({ children }: { children: React.ReactNode }) {
  return <AppShell>{children}</AppShell>;
}
