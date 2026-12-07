import type { Metadata } from "next";
import { getApp } from "@/apps/registry";
import { AppHost } from "@/components/apps/AppHost";

type Params = Promise<{ appId: string; rest?: string[] }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { appId } = await params;
  const app = getApp(appId);
  return { title: app?.name ?? "Arcade", robots: { index: false } };
}

export default async function AppPage({ params }: { params: Params }) {
  const { appId, rest } = await params;
  return <AppHost appId={appId} rest={rest ?? []} />;
}
