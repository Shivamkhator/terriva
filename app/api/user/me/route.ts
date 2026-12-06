import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";
import { authOptions } from "@/lib/auth";
import { hashEmail } from "@/lib/crypto";
import { calculateInsights } from "@/lib/cycleInsights";
import {
  getCachedUserPreferences,
  revalidateUserData,
} from "@/lib/userData";
import {
  checkEndpointRateLimit,
  RATE_LIMIT_POLICIES,
  rateLimitExceededResponse,
} from "@/lib/rateLimit";
import {
  parseJsonBody,
  validateUserPreferencesInput,
} from "@/lib/validation";
import { jsonError, logServerError } from "@/lib/errorHandler";

export async function GET(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.email) {
      const rl = checkEndpointRateLimit(req, RATE_LIMIT_POLICIES.dataRead);
      if (!rl.allowed) return rateLimitExceededResponse(rl);
      return jsonError("Unauthorized", 401);
    }

    const accountKey = session.user.id ?? session.user.email;
    const rl = checkEndpointRateLimit(
      req,
      RATE_LIMIT_POLICIES.dataRead,
      accountKey,
    );
    if (!rl.allowed) return rateLimitExceededResponse(rl);

    const user = session.user.id
      ? await getCachedUserPreferences(session.user.id)
      : await prisma.user.findUnique({
          where: { emailHash: hashEmail(session.user.email) },
          select: {
            emailNotifications: true,
            defaultCycleLength: true,
            defaultPeriodLength: true,
          },
        });

    if (!user) {
      return jsonError("User not found", 404, rl.headers);
    }

    return NextResponse.json(user, { headers: rl.headers });
  } catch {
    logServerError("user.me.get");
    return jsonError("Failed to fetch user profile", 500);
  }
}

export async function PATCH(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.email) {
      const rl = checkEndpointRateLimit(req, RATE_LIMIT_POLICIES.dataWrite);
      if (!rl.allowed) return rateLimitExceededResponse(rl);
      return jsonError("Unauthorized", 401);
    }

    const accountKey = session.user.id ?? session.user.email;
    const rl = checkEndpointRateLimit(
      req,
      RATE_LIMIT_POLICIES.dataWrite,
      accountKey,
    );
    if (!rl.allowed) return rateLimitExceededResponse(rl);

    const parsedBody = await parseJsonBody(req, 8192);
    if (!parsedBody.ok) {
      return jsonError(parsedBody.error, 400, rl.headers);
    }

    const validated = validateUserPreferencesInput(parsedBody.data);
    if (!validated.ok) {
      return jsonError(validated.error, 400, rl.headers);
    }

    const { defaultCycleLength, defaultPeriodLength } = validated.data;

    const updatedUser = await prisma.user.update({
      where: session.user.id
        ? { id: session.user.id }
        : { emailHash: hashEmail(session.user.email) },
      data: {
        defaultCycleLength,
        defaultPeriodLength,
      },
      select: {
        id: true,
        emailNotifications: true,
        defaultCycleLength: true,
        defaultPeriodLength: true,
      },
    });

    const periods = await prisma.period.findMany({
      where: { userId: updatedUser.id },
    });

    const insights = calculateInsights(periods, {
      defaultCycleLength: updatedUser.defaultCycleLength,
      defaultPeriodLength: updatedUser.defaultPeriodLength,
    });

    if (insights) {
      await prisma.cycleInsight.upsert({
        where: { userId: updatedUser.id },
        update: {
          avgCycleLength: insights.avgCycleLength,
          avgPeriodLength: insights.avgPeriodLength,
          nextPeriodDate: insights.nextPeriodDate,
          totalPeriods: insights.totalPeriods,
        },
        create: {
          userId: updatedUser.id,
          avgCycleLength: insights.avgCycleLength,
          avgPeriodLength: insights.avgPeriodLength,
          nextPeriodDate: insights.nextPeriodDate,
          totalPeriods: insights.totalPeriods,
        },
      });
    }

    revalidateUserData(updatedUser.id);

    return NextResponse.json(
      {
        emailNotifications: updatedUser.emailNotifications,
        defaultCycleLength: updatedUser.defaultCycleLength,
        defaultPeriodLength: updatedUser.defaultPeriodLength,
      },
      { headers: rl.headers },
    );
  } catch {
    logServerError("user.me.patch");
    return jsonError("Failed to update preferences", 500);
  }
}
