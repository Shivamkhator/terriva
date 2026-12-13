import type { Metadata } from "next";
import { getServerSession } from "next-auth";
import { PasskeyGuard } from "@/components/PasskeyGuard";
import { authOptions } from "@/lib/auth";
import { isPasskeyCookieValid } from "@/lib/passkeyCookie";
import { getUserPageBundle, resolveExistingUserId } from "@/lib/userData";
import { redirect } from "next/navigation";
import ProfileClient from "./ProfileClient";

export const metadata: Metadata = {
  title: "Profile",
  robots: {
    index: false,
    follow: false,
  },
};

export default async function ProfilePage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const session = await getServerSession(authOptions);
  const userId =
    session?.user?.id ?? (await resolveExistingUserId(session));

  if (!session?.user || !userId) redirect("/login");

  const resolvedParams = await searchParams;
  const initialTab =
    resolvedParams?.tab === "customize" ? "customize" : "account";

  const [initialUnlocked, bundle] = await Promise.all([
    isPasskeyCookieValid(userId),
    getUserPageBundle(userId, {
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
      <ProfileClient
        user={{ ...session.user, id: userId }}
        initialTab={initialTab}
        initialPreferences={bundle.preferences}
        initialInsights={bundle.insights ?? null}
        passkeyCount={bundle.passkeyCount ?? 0}
        flowCount={bundle.flowCount ?? 0}
      />
    </PasskeyGuard>
  );
}
