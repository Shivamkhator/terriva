import { getServerSession } from "next-auth";
import { PasskeyGuard } from "@/components/PasskeyGuard";
import { authOptions } from "@/lib/auth";
import { getUserPageBundle } from "@/lib/userData";
import { isPasskeyCookieValid } from "@/lib/passkeyCookie";
import { redirect } from "next/navigation";
import InsightsClient from "./InsightsClient";

export default async function InsightsPage({
  searchParams,
}: {
  searchParams?: Promise<{ tab?: string }>;
}) {
  const session = await getServerSession(authOptions);

  if (!session) redirect("/login");

  const resolvedParams = searchParams ? await searchParams : {};
  const initialTab = resolvedParams?.tab === "clarity" ? "clarity" : "insights";

  const userId = session.user?.id;
  const [bundle, initialUnlocked] = userId
    ? await Promise.all([
        getUserPageBundle(userId, {
          includePeriods: true,
          includeFlows: true,
          includeInsights: true,
          includePreferences: true,
          includeCounts: true,
        }).catch(() => null),
        isPasskeyCookieValid(userId),
      ])
    : [null, false];

  if (bundle && !bundle.exists) {
    redirect("/login");
  }

  const passkeyCount = bundle?.passkeyCount;
  const initialDefaults = bundle?.preferences
    ? {
        defaultCycleLength: bundle.preferences.defaultCycleLength,
        defaultPeriodLength: bundle.preferences.defaultPeriodLength,
      }
    : undefined;

  return (
    <PasskeyGuard
      userId={userId}
      initialUnlocked={initialUnlocked}
      initialHasPasskeys={
        typeof passkeyCount === "number" ? passkeyCount > 0 : undefined
      }
      initialPasskeyCount={passkeyCount}
    >
      <InsightsClient
        user={session.user}
        initialTab={initialTab}
        initialPeriods={bundle?.periods}
        initialFlows={bundle?.flows}
        initialInsights={bundle?.insights}
        initialDefaults={initialDefaults}
      />
    </PasskeyGuard>
  );
}
