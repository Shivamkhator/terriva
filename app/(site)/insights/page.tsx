import { getServerSession } from "next-auth";
import { PasskeyGuard } from "@/components/PasskeyGuard";
import { authOptions } from "@/lib/auth";
import {
  getCachedPeriods,
  getCachedFlows,
  getCachedInsights,
  getCachedUserPreferences,
  getCachedPasskeyCount,
} from "@/lib/userData";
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
  const [
    initialPeriods,
    initialFlows,
    initialInsights,
    userPrefs,
    passkeyCount,
    initialUnlocked,
  ] = userId
    ? await Promise.all([
        getCachedPeriods(userId).catch(() => undefined),
        getCachedFlows(userId).catch(() => undefined),
        getCachedInsights(userId).catch(() => undefined),
        getCachedUserPreferences(userId).catch(() => null),
        getCachedPasskeyCount(userId).catch(() => 0),
        isPasskeyCookieValid(userId),
      ])
    : [undefined, undefined, undefined, null, 0, false];

  const initialDefaults = {
    defaultCycleLength: userPrefs?.defaultCycleLength ?? 28,
    defaultPeriodLength: userPrefs?.defaultPeriodLength ?? 5,
  };

  return (
    <PasskeyGuard
      userId={userId}
      initialUnlocked={initialUnlocked}
      initialHasPasskeys={passkeyCount > 0}
      initialPasskeyCount={passkeyCount}
    >
      <InsightsClient
        user={session.user}
        initialTab={initialTab}
        initialPeriods={initialPeriods}
        initialFlows={initialFlows}
        initialInsights={initialInsights}
        initialDefaults={initialDefaults}
      />
    </PasskeyGuard>
  );
}
