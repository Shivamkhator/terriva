import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { getCachedInsights, getCachedPeriods } from "@/lib/userData";
import HomeClient from "./HomeClient";

export default async function HomePage() {
  const session = await getServerSession(authOptions);
  const userId = session?.user?.id;

  const [initialInsights, initialPeriods] = userId
    ? await Promise.all([
        getCachedInsights(userId).catch(() => undefined),
        getCachedPeriods(userId).catch(() => undefined),
      ])
    : [undefined, undefined];

  return (
    <HomeClient
      initialSession={session}
      initialInsights={initialInsights}
      initialPeriods={initialPeriods}
    />
  );
}
