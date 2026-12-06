import { NextRequest, NextResponse, after } from "next/server";
import { calculateInsights } from "@/lib/cycleInsights";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { embedPeriodData } from "@/lib/embeddings";
import { hashEmail } from "@/lib/crypto";
import {
  getCachedPeriods,
  getCachedUserPreferences,
  revalidateUserData,
} from "@/lib/userData";
import {
  checkEndpointRateLimit,
  RATE_LIMIT_POLICIES,
  rateLimitExceededResponse,
} from "@/lib/rateLimit";
import { parseJsonBody, validatePeriodCreateInput } from "@/lib/validation";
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

// GET all periods for current user
export async function GET(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.email) {
      const rl = checkEndpointRateLimit(req, RATE_LIMIT_POLICIES.dataRead);
      if (!rl.allowed) return rateLimitExceededResponse(rl);
      return jsonError("Unauthorized", 401);
    }

    const userId = await resolveUserId(session);
    if (!userId) {
      return jsonError("User not found", 404);
    }

    const rl = checkEndpointRateLimit(req, RATE_LIMIT_POLICIES.dataRead, userId);
    if (!rl.allowed) return rateLimitExceededResponse(rl);

    const periods = await getCachedPeriods(userId);
    return NextResponse.json(periods, { headers: rl.headers });
  } catch {
    logServerError("periods.get");
    return jsonError("Failed to fetch periods", 500);
  }
}

// POST create new period
export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.email) {
      const rl = checkEndpointRateLimit(req, RATE_LIMIT_POLICIES.dataWrite);
      if (!rl.allowed) return rateLimitExceededResponse(rl);
      return jsonError("Unauthorized", 401);
    }

    const userId = await resolveUserId(session);
    if (!userId) {
      return jsonError("User not found", 404);
    }

    const rl = checkEndpointRateLimit(
      req,
      RATE_LIMIT_POLICIES.dataWrite,
      userId,
    );
    if (!rl.allowed) return rateLimitExceededResponse(rl);

    const parsedBody = await parseJsonBody(req, 8192);
    if (!parsedBody.ok) {
      return jsonError(parsedBody.error, 400, rl.headers);
    }

    const validated = validatePeriodCreateInput(parsedBody.data);
    if (!validated.ok) {
      return jsonError(validated.error, 400, rl.headers);
    }

    const { startDate, endDate } = validated.data;

    const [userPrefs, period] = await Promise.all([
      getCachedUserPreferences(userId),
      prisma.period.upsert({
        where: {
          userId_startDate: {
            userId,
            startDate,
          },
        },
        update: {
          endDate,
        },
        create: {
          userId,
          startDate,
          endDate,
        },
      }),
    ]);

    // Embed in the background so saving returns immediately
    after(async () => {
      try {
        await embedPeriodData(period);
      } catch {
        logServerError("periods.embedBackground");
      }
    });

    const allPeriods = await prisma.period.findMany({
      where: { userId },
    });

    const insights = calculateInsights(allPeriods, {
      defaultCycleLength: userPrefs?.defaultCycleLength,
      defaultPeriodLength: userPrefs?.defaultPeriodLength,
    });

    if (insights) {
      await prisma.cycleInsight.upsert({
        where: { userId },
        update: {
          avgCycleLength: insights.avgCycleLength,
          avgPeriodLength: insights.avgPeriodLength,
          nextPeriodDate: insights.nextPeriodDate,
          totalPeriods: insights.totalPeriods,
        },
        create: {
          userId,
          avgCycleLength: insights.avgCycleLength,
          avgPeriodLength: insights.avgPeriodLength,
          nextPeriodDate: insights.nextPeriodDate,
          totalPeriods: insights.totalPeriods,
        },
      });
    }

    revalidateUserData(userId);
    return NextResponse.json(period, { headers: rl.headers });
  } catch {
    logServerError("periods.post");
    return jsonError("Failed to create period", 500);
  }
}
