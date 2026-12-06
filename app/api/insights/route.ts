import { NextResponse } from "next/server";
import { authOptions } from "@/lib/auth";
import { getCachedInsights } from "@/lib/userData";
import { getServerSession } from "next-auth";
import {
  checkEndpointRateLimit,
  RATE_LIMIT_POLICIES,
  rateLimitExceededResponse,
} from "@/lib/rateLimit";
import { jsonError, logServerError } from "@/lib/errorHandler";

export async function GET(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      const rl = checkEndpointRateLimit(req, RATE_LIMIT_POLICIES.dataRead);
      if (!rl.allowed) return rateLimitExceededResponse(rl);
      return jsonError("Unauthorized", 401);
    }

    const rl = checkEndpointRateLimit(
      req,
      RATE_LIMIT_POLICIES.dataRead,
      session.user.id,
    );
    if (!rl.allowed) return rateLimitExceededResponse(rl);

    const insights = await getCachedInsights(session.user.id);

    return NextResponse.json(insights, { headers: rl.headers });
  } catch {
    logServerError("insights.get");
    return jsonError("Failed to fetch insights", 500);
  }
}
