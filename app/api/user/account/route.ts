import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { hashEmail } from "@/lib/crypto";
import { clearPasskeyUnlockCookie } from "@/lib/passkeyCookie";
import {
  checkEndpointRateLimit,
  RATE_LIMIT_POLICIES,
  rateLimitExceededResponse,
} from "@/lib/rateLimit";
import { jsonError, logServerError } from "@/lib/errorHandler";

async function resolveUserId(session: {
  user?: { id?: string; email?: string | null };
}) {
  if (session.user?.id) return session.user.id;
  if (!session.user?.email) return null;
  const user = await prisma.user.findUnique({
    where: { emailHash: hashEmail(session.user.email) },
    select: { id: true },
  });
  return user?.id ?? null;
}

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

    const userId = await resolveUserId(session);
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
