import type { Metadata } from "next";
import { getServerSession } from "next-auth";
import { PasskeyGuard } from "@/components/PasskeyGuard";
import { authOptions } from "@/lib/auth";
import { isPasskeyCookieValid } from "@/lib/passkeyCookie";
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

  if (!session?.user?.id) redirect("/login");

  const resolvedParams = await searchParams;
  const initialTab =
    resolvedParams?.tab === "customize" ? "customize" : "account";
  const initialUnlocked = await isPasskeyCookieValid(session.user.id);

  return (
    <PasskeyGuard userId={session.user.id} initialUnlocked={initialUnlocked}>
      <ProfileClient user={session.user} initialTab={initialTab} />
    </PasskeyGuard>
  );
}
