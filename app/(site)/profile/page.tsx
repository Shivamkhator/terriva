import { getServerSession } from "next-auth";
import { PasskeyGuard } from "@/components/PasskeyGuard";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { hashEmail } from "@/lib/crypto";
import {
  getCachedFlowCount,
  getCachedInsights,
  getCachedPasskeyCount,
  getCachedUserPreferences,
} from "@/lib/userData";
import { isPasskeyCookieValid } from "@/lib/passkeyCookie";
import { redirect } from "next/navigation";
import ProfileClient from "./ProfileClient";

export default async function ProfilePage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const session = await getServerSession(authOptions);

  if (!session) redirect("/login");

  const resolvedParams = await searchParams;
  const initialTab =
    resolvedParams?.tab === "customize" ? "customize" : "account";

  const userId = session.user?.id;
  const [
    cachedPrefs,
    initialInsights,
    passkeyCount,
    flowCount,
    initialUnlocked,
  ] = await Promise.all([
    userId
      ? getCachedUserPreferences(userId).catch(() => null)
      : session.user?.email
        ? prisma.user
            .findUnique({
              where: { emailHash: hashEmail(session.user.email) },
              select: {
                emailNotifications: true,
                defaultCycleLength: true,
                defaultPeriodLength: true,
              },
            })
            .catch(() => null)
        : Promise.resolve(null),
    userId
      ? getCachedInsights(userId).catch(() => null)
      : Promise.resolve(null),
    userId
      ? getCachedPasskeyCount(userId).catch(() => 0)
      : Promise.resolve(0),
    userId ? getCachedFlowCount(userId).catch(() => 0) : Promise.resolve(0),
    isPasskeyCookieValid(userId),
  ]);

  const initialPreferences = cachedPrefs ?? {
    emailNotifications: false,
    defaultCycleLength: 28,
    defaultPeriodLength: 5,
  };

  return (
    <PasskeyGuard
      userId={userId}
      initialUnlocked={initialUnlocked}
      initialHasPasskeys={passkeyCount > 0}
      initialPasskeyCount={passkeyCount}
    >
      <ProfileClient
        user={session.user}
        initialTab={initialTab}
        initialPreferences={initialPreferences}
        initialInsights={initialInsights}
        passkeyCount={passkeyCount}
        flowCount={flowCount}
      />
    </PasskeyGuard>
  );
}
