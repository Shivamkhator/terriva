import type { Metadata } from "next";
import { getServerSession } from "next-auth";
import { PasskeyGuard } from "@/components/PasskeyGuard";
import { authOptions } from "@/lib/auth";
import { isPasskeyCookieValid } from "@/lib/passkeyCookie";
import { getUserPageBundle, resolveExistingUserId } from "@/lib/userData";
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
  const userId =
    session?.user?.id ?? (await resolveExistingUserId(session));

  if (!session?.user || !userId) redirect("/login");

  const resolvedParams = searchParams ? await searchParams : {};
  const initialTab = resolvedParams?.tab === "clarity" ? "clarity" : "insights";

  const [initialUnlocked, bundle] = await Promise.all([
    isPasskeyCookieValid(userId),
    getUserPageBundle(userId, {
      includePeriods: true,
      includeFlows: true,
      includeInsights: true,
      includePreferences: true,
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
      <InsightsClient
        user={{ ...session.user, id: userId }}
        initialTab={initialTab}
        initialPeriods={bundle.periods ?? []}
        initialFlows={bundle.flows ?? []}
        initialInsights={bundle.insights ?? null}
        initialDefaults={
          bundle.preferences
            ? {
                defaultCycleLength: bundle.preferences.defaultCycleLength,
                defaultPeriodLength: bundle.preferences.defaultPeriodLength,
              }
            : undefined
        }
      />
    </PasskeyGuard>
  );
}
