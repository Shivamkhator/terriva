import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { getUserPageBundle } from "@/lib/userData";
import HomeClient from "./HomeClient";

export default async function HomePage() {
  const session = await getServerSession(authOptions);
  const userId = session?.user?.id;

  const bundle = userId
    ? await getUserPageBundle(userId, {
        includeInsights: true,
        includePeriods: true,
      }).catch(() => null)
    : null;

  return (
    <HomeClient
      initialSession={session}
      initialInsights={bundle?.exists ? bundle.insights : undefined}
      initialPeriods={bundle?.exists ? bundle.periods : undefined}
    />
  );
}
