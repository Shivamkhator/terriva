import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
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
    if (!rl.allowed) {
      return rateLimitExceededResponse(rl);
    }

    const passkeyCount = await prisma.passkey.count({
      where: { userId: session.user.id },
    });

    return NextResponse.json(
      {
        hasPasskeys: passkeyCount > 0,
        count: passkeyCount,
      },
      { headers: rl.headers },
    );
  } catch {
    logServerError("passkey.check");
    return jsonError("Failed to check passkeys", 500);
  }
}
