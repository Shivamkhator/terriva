import { getServerSession } from "next-auth";
import { PasskeyGuard } from "@/components/PasskeyGuard";
import { authOptions } from "@/lib/auth";
import {
  getCachedPeriods,
  getCachedFlows,
  getCachedInsights,
  getCachedUserPreferences,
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
    initialUnlocked,
  ] = userId
    ? await Promise.all([
        getCachedPeriods(userId).catch(() => undefined),
        getCachedFlows(userId).catch(() => undefined),
        getCachedInsights(userId).catch(() => undefined),
        getCachedUserPreferences(userId).catch(() => null),
        isPasskeyCookieValid(userId),
      ])
    : [undefined, undefined, undefined, null, false];

  const initialDefaults = userPrefs
    ? {
        defaultCycleLength: userPrefs.defaultCycleLength,
        defaultPeriodLength: userPrefs.defaultPeriodLength,
      }
    : undefined;

  return (
    <PasskeyGuard initialUnlocked={initialUnlocked}>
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
