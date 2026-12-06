import { getServerSession } from "next-auth";
import { PasskeyGuard } from "@/components/PasskeyGuard";
import { authOptions } from "@/lib/auth";
import { getUserPageBundle } from "@/lib/userData";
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
  const [bundle, initialUnlocked] = userId
    ? await Promise.all([
        getUserPageBundle(userId, {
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

  return (
    <PasskeyGuard
      userId={userId}
      initialUnlocked={initialUnlocked}
      initialHasPasskeys={
        typeof passkeyCount === "number" ? passkeyCount > 0 : undefined
      }
      initialPasskeyCount={passkeyCount}
    >
      <ProfileClient
        user={session.user}
        initialTab={initialTab}
        initialPreferences={bundle?.preferences}
        initialInsights={bundle?.insights}
        passkeyCount={passkeyCount ?? 0}
        flowCount={bundle?.flowCount ?? 0}
      />
    </PasskeyGuard>
  );
}
