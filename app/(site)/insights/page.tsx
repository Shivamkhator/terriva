import type { Metadata } from "next";
import { getServerSession } from "next-auth";
import { PasskeyGuard } from "@/components/PasskeyGuard";
import { authOptions } from "@/lib/auth";
import { isPasskeyCookieValid } from "@/lib/passkeyCookie";
import { redirect } from "next/navigation";
import InsightsClient from "./InsightsClient";

export const metadata: Metadata = {
  title: "Insights & Assistant",
  robots: {
    index: false,
    follow: false,
  },
};

export default async function InsightsPage({
  searchParams,
}: {
  searchParams?: Promise<{ tab?: string }>;
}) {
  const session = await getServerSession(authOptions);

  if (!session?.user?.id) redirect("/login");

  const resolvedParams = searchParams ? await searchParams : {};
  const initialTab = resolvedParams?.tab === "clarity" ? "clarity" : "insights";
  const initialUnlocked = await isPasskeyCookieValid(session.user.id);

  return (
    <PasskeyGuard userId={session.user.id} initialUnlocked={initialUnlocked}>
      <InsightsClient user={session.user} initialTab={initialTab} />
    </PasskeyGuard>
  );
}
