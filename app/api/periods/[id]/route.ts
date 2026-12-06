import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { calculateInsights } from "@/lib/cycleInsights";
import { deleteEmbedding } from "@/lib/embeddings";
import { revalidateUserData } from "@/lib/userData";
import {
  checkEndpointRateLimit,
  RATE_LIMIT_POLICIES,
  rateLimitExceededResponse,
} from "@/lib/rateLimit";
import { validateEntityId } from "@/lib/validation";
import { jsonError, logServerError } from "@/lib/errorHandler";

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const session = await getServerSession(authOptions);

    if (!session?.user?.email || !session?.user?.id) {
      const rl = checkEndpointRateLimit(req, RATE_LIMIT_POLICIES.dataWrite);
      if (!rl.allowed) return rateLimitExceededResponse(rl);
      return jsonError("Unauthorized", 401);
    }

    const rl = checkEndpointRateLimit(
      req,
      RATE_LIMIT_POLICIES.dataWrite,
      session.user.id,
    );
    if (!rl.allowed) return rateLimitExceededResponse(rl);

    const validatedId = validateEntityId(id);
    if (!validatedId.ok) {
      return jsonError(validatedId.error, 400, rl.headers);
    }

    const period = await prisma.period.findUnique({
      where: { id: validatedId.data },
    });

    if (!period) {
      return jsonError("Period not found", 404, rl.headers);
    }

    if (period.userId !== session.user.id) {
      return jsonError("Forbidden", 403, rl.headers);
    }

    await Promise.all([
      prisma.period.delete({
        where: { id: validatedId.data },
      }),
      deleteEmbedding(session.user.id, "period", validatedId.data),
    ]);

    const [allPeriods, user] = await Promise.all([
      prisma.period.findMany({
        where: { userId: session.user.id },
      }),
      prisma.user.findUnique({
        where: { id: session.user.id },
        select: { defaultCycleLength: true, defaultPeriodLength: true },
      }),
    ]);

    const insights = calculateInsights(allPeriods, {
      defaultCycleLength: user?.defaultCycleLength,
      defaultPeriodLength: user?.defaultPeriodLength,
    });

    if (insights) {
      await prisma.cycleInsight.upsert({
        where: {
          userId: session.user.id,
        },
        update: {
          avgCycleLength: insights.avgCycleLength,
          avgPeriodLength: insights.avgPeriodLength,
          nextPeriodDate: insights.nextPeriodDate,
          totalPeriods: insights.totalPeriods,
        },
        create: {
          userId: session.user.id,
          avgCycleLength: insights.avgCycleLength,
          avgPeriodLength: insights.avgPeriodLength,
          nextPeriodDate: insights.nextPeriodDate,
          totalPeriods: insights.totalPeriods,
        },
      });
    } else {
      await prisma.cycleInsight.deleteMany({
        where: { userId: session.user.id },
      });
    }

    revalidateUserData(session.user.id);

    return NextResponse.json({ success: true }, { headers: rl.headers });
  } catch {
    logServerError("periods.deleteById");
    return jsonError("Failed to delete period", 500);
  }
}
