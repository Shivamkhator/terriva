import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { clearPasskeyUnlockCookie } from "@/lib/passkeyCookie";
import { resolveExistingUserId } from "@/lib/userData";
import {
  checkEndpointRateLimit,
  RATE_LIMIT_POLICIES,
  rateLimitExceededResponse,
} from "@/lib/rateLimit";
import { jsonError, logServerError } from "@/lib/errorHandler";

export async function DELETE(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.email) {
      const rl = checkEndpointRateLimit(
        req,
        RATE_LIMIT_POLICIES.destructiveWrite,
      );
      if (!rl.allowed) return rateLimitExceededResponse(rl);
      return jsonError("Unauthorized", 401);
    }

    const userId = await resolveExistingUserId(session);
    if (!userId) {
      return jsonError("User not found", 404);
    }

    const rl = checkEndpointRateLimit(
      req,
      RATE_LIMIT_POLICIES.destructiveWrite,
      userId,
    );
    if (!rl.allowed) return rateLimitExceededResponse(rl);

    // Deleting User cascades to Account, Session, Passkey, PasskeyChallenge,
    // Period, DailyFlow, CycleInsight, and Embedding.
    await prisma.user.delete({
      where: { id: userId },
    });

    const res = NextResponse.json({ success: true }, { headers: rl.headers });
    clearPasskeyUnlockCookie(res);
    return res;
  } catch {
    logServerError("user.account.delete");
    return jsonError("Failed to delete account", 500);
  }
}
