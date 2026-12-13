import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { getUserPageBundle, resolveExistingUserId } from "@/lib/userData";
import {
  checkEndpointRateLimit,
  RATE_LIMIT_POLICIES,
  rateLimitExceededResponse,
} from "@/lib/rateLimit";
import { jsonError, logServerError } from "@/lib/errorHandler";

export async function GET(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    const userId = await resolveExistingUserId(session);
    if (!userId) {
      const rl = checkEndpointRateLimit(req, RATE_LIMIT_POLICIES.dataRead);
      if (!rl.allowed) return rateLimitExceededResponse(rl);
      return jsonError("Unauthorized", 401);
    }

    const rl = checkEndpointRateLimit(req, RATE_LIMIT_POLICIES.dataRead, userId);
    if (!rl.allowed) return rateLimitExceededResponse(rl);

    const params = req.nextUrl.searchParams;
    const includePeriods = params.get("periods") !== "0";
    const includeFlows = params.get("flows") !== "0";
    const includeInsights = params.get("insights") !== "0";
    const includePreferences = params.get("preferences") === "1";
    const includeCounts = params.get("counts") === "1";

    const bundle = await getUserPageBundle(userId, {
      includePeriods,
      includeFlows,
      includeInsights,
      includePreferences,
      includeCounts,
    });

    if (!bundle.exists) {
      return jsonError("User not found", 404, rl.headers);
    }

    return NextResponse.json(
      {
        ...(includePeriods ? { periods: bundle.periods ?? [] } : {}),
        ...(includeFlows ? { flows: bundle.flows ?? [] } : {}),
        ...(includeInsights ? { insights: bundle.insights ?? null } : {}),
        ...(includePreferences ? { preferences: bundle.preferences } : {}),
        ...(includeCounts
          ? {
              passkeyInfo: {
                hasPasskeys: (bundle.passkeyCount ?? 0) > 0,
                count: bundle.passkeyCount ?? 0,
              },
            }
          : {}),
      },
      { headers: rl.headers },
    );
  } catch {
    logServerError("user.bundle.get");
    return jsonError("Failed to load user bundle", 500);
  }
}
