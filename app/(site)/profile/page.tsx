import { getServerSession } from "next-auth";
import { PasskeyGuard } from "@/components/PasskeyGuard";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { hashEmail } from "@/lib/crypto";
import { redirect } from "next/navigation";
import ProfileClient from "./ProfileClient";

export default async function ProfilePage() {
  const session = await getServerSession(authOptions);

  if (!session) redirect("/login");

  let initialPreferences = {
    emailNotifications: false,
    defaultCycleLength: 28,
    defaultPeriodLength: 5,
  };

  if (session.user?.id || session.user?.email) {
    try {
      const dbUser = await prisma.user.findUnique({
        where: session.user.id
          ? { id: session.user.id }
          : { emailHash: hashEmail(session.user.email!) },
        select: {
          emailNotifications: true,
          defaultCycleLength: true,
          defaultPeriodLength: true,
        },
      });

      if (dbUser) {
        initialPreferences = dbUser;
      }
    } catch (error) {
      console.error("Failed to preload profile preferences:", error);
    }
  }

  return (
    <PasskeyGuard>
      <ProfileClient
        user={session.user}
        initialPreferences={initialPreferences}
      />
    </PasskeyGuard>
  );
}
