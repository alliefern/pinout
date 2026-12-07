import type { Metadata } from "next";
import { WalletPage } from "@/components/wallet/WalletPage";

export const metadata: Metadata = { title: "Wallet", robots: { index: false } };
export const dynamic = "force-dynamic";

/** Reads the billing flag on the server, so turning it on is an env change, not a deploy of new client code. */
export default function Page() {
  return <WalletPage billingEnabled={process.env.BILLING_ENABLED === "true"} />;
}
