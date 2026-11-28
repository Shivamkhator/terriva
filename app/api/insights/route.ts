import { authOptions } from "@/lib/auth";
import { getCachedInsights } from "@/lib/userData";
import { getServerSession } from "next-auth";

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return new Response("Unauthorized", { status: 401 });
  }

  const insights = await getCachedInsights(session.user.id);

  return Response.json(insights);
}
