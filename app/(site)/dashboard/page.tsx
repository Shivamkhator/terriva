import type { Metadata } from "next";
import { getServerSession } from "next-auth";
import { PasskeyGuard } from "@/components/PasskeyGuard";
import { authOptions } from "@/lib/auth";
import { isPasskeyCookieValid } from "@/lib/passkeyCookie";
import { redirect } from "next/navigation";
import DashboardClient from "./DashboardClient";

export const metadata: Metadata = {
  title: "Dashboard",
  robots: {
    index: false,
    follow: false,
  },
};

export default async function DashboardPage() {
  const session = await getServerSession(authOptions);

  if (!session?.user?.id) redirect("/login");

  const initialUnlocked = await isPasskeyCookieValid(session.user.id);

  return (
    <PasskeyGuard userId={session.user.id} initialUnlocked={initialUnlocked}>
      <DashboardClient user={session.user} />
    </PasskeyGuard>
  );
}
