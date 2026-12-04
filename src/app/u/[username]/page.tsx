import type { Metadata } from "next";
import { ProfilePage } from "./ProfilePage";
import { getAnonSupabase, supabaseConfigured } from "@/lib/supabase/server";

type Props = { params: Promise<{ username: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { username } = await params;
  const handle = decodeURIComponent(username);
  let description = `${handle} on Gone Shipping, the AI builders chat.`;
  if (supabaseConfigured) {
    const { data } = await getAnonSupabase().from("profiles").select("pin,status").ilike("handle", handle).maybeSingle();
    if (data) description = `PIN #${String(data.pin).padStart(4, "0")} · ${data.status} · Gone Shipping`;
  }
  return { title: handle, description, openGraph: { title: `${handle} · Gone Shipping`, description } };
}

export default async function Page({ params }: Props) {
  const { username } = await params;
  return <ProfilePage handle={decodeURIComponent(username)} />;
}
