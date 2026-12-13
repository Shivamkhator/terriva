import type { Metadata } from "next";
import { getServerSession } from "next-auth";
import { PasskeyGuard } from "@/components/PasskeyGuard";
import { authOptions } from "@/lib/auth";
import { isPasskeyCookieValid } from "@/lib/passkeyCookie";
import { getUserPageBundle, resolveExistingUserId } from "@/lib/userData";
import { redirect } from "next/navigation";
import DashboardClient from "./DashboardClient";

export const metadata: Metadata = {
  title: "Dashboard",
  robots: {
    index: false,
    follow: false,
  },
};

export default async function DashboardPage() {
  const session = await getServerSession(authOptions);
  const userId =
    session?.user?.id ?? (await resolveExistingUserId(session));

  if (!session?.user || !userId) redirect("/login");

  const [initialUnlocked, bundle] = await Promise.all([
    isPasskeyCookieValid(userId),
    getUserPageBundle(userId, {
      includePeriods: true,
      includeFlows: true,
      includeInsights: true,
      includeCounts: true,
    }),
  ]);

  if (!bundle.exists) redirect("/login");

  return (
    <PasskeyGuard
      userId={userId}
      initialUnlocked={initialUnlocked}
      initialPasskeyCount={bundle.passkeyCount ?? 0}
    >
      <DashboardClient
        user={{ ...session.user, id: userId }}
        initialPeriods={bundle.periods ?? []}
        initialFlows={bundle.flows ?? []}
        initialInsights={bundle.insights ?? null}
      />
    </PasskeyGuard>
  );
}
