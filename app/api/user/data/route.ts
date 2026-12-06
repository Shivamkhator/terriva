import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { hashEmail } from "@/lib/crypto";
import { revalidateUserData } from "@/lib/userData";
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

    await prisma.$transaction([
      prisma.embedding.deleteMany({ where: { userId } }),
      prisma.cycleInsight.deleteMany({ where: { userId } }),
      prisma.dailyFlow.deleteMany({ where: { userId } }),
      prisma.period.deleteMany({ where: { userId } }),
    ]);

    revalidateUserData(userId);
    return NextResponse.json({ success: true }, { headers: rl.headers });
  } catch {
    logServerError("user.data.delete");
    return jsonError("Failed to delete cycle data", 500);
  }
}
