import { getServerSession } from "next-auth";
import { PasskeyGuard } from "@/components/PasskeyGuard";
import { authOptions } from "@/lib/auth";
import { isPasskeyCookieValid } from "@/lib/passkeyCookie";
import { redirect } from "next/navigation";
import DashboardClient from "./DashboardClient";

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
