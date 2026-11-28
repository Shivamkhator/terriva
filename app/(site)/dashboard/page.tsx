import { getServerSession } from "next-auth";
import { PasskeyGuard } from "@/components/PasskeyGuard";
import { authOptions } from "@/lib/auth";
import {
  getCachedPeriods,
  getCachedFlows,
  getCachedInsights,
} from "@/lib/userData";
import { isPasskeyCookieValid } from "@/lib/passkeyCookie";
import { redirect } from "next/navigation";
import DashboardClient from "./DashboardClient";

export default async function DashboardPage() {
  const session = await getServerSession(authOptions);

  if (!session) redirect("/login");

  const userId = session.user?.id;
  const [initialPeriods, initialFlows, initialInsights, initialUnlocked] =
    userId
      ? await Promise.all([
          getCachedPeriods(userId).catch(() => undefined),
          getCachedFlows(userId).catch(() => undefined),
          getCachedInsights(userId).catch(() => undefined),
          isPasskeyCookieValid(userId),
        ])
      : [undefined, undefined, undefined, false];

  return (
    <PasskeyGuard initialUnlocked={initialUnlocked}>
      <DashboardClient
        user={session.user}
        initialPeriods={initialPeriods}
        initialFlows={initialFlows}
        initialInsights={initialInsights}
      />
    </PasskeyGuard>
  );
}
