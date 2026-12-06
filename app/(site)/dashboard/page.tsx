import { getServerSession } from "next-auth";
import { PasskeyGuard } from "@/components/PasskeyGuard";
import { authOptions } from "@/lib/auth";
import { getUserPageBundle } from "@/lib/userData";
import { isPasskeyCookieValid } from "@/lib/passkeyCookie";
import { redirect } from "next/navigation";
import DashboardClient from "./DashboardClient";

export default async function DashboardPage() {
  const session = await getServerSession(authOptions);

  if (!session) redirect("/login");

  const userId = session.user?.id;
  const [bundle, initialUnlocked] = userId
    ? await Promise.all([
        getUserPageBundle(userId, {
          includePeriods: true,
          includeFlows: true,
          includeInsights: true,
          includeCounts: true,
        }).catch(() => null),
        isPasskeyCookieValid(userId),
      ])
    : [null, false];

  if (bundle && !bundle.exists) {
    redirect("/login");
  }

  const passkeyCount = bundle?.passkeyCount;

  return (
    <PasskeyGuard
      userId={userId}
      initialUnlocked={initialUnlocked}
      initialHasPasskeys={
        typeof passkeyCount === "number" ? passkeyCount > 0 : undefined
      }
      initialPasskeyCount={passkeyCount}
    >
      <DashboardClient
        user={session.user}
        initialPeriods={bundle?.periods}
        initialFlows={bundle?.flows}
        initialInsights={bundle?.insights}
      />
    </PasskeyGuard>
  );
}
