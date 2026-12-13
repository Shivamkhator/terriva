import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { decrypt, hashEmail } from "@/lib/crypto";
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

export async function GET(req: Request) {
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

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        emailEnc: true,
        nameEnc: true,
        emailNotifications: true,
        defaultCycleLength: true,
        defaultPeriodLength: true,
        consentAcceptedAt: true,
        privacyVersion: true,
        periods: {
          orderBy: { startDate: "desc" },
          select: { id: true, startDate: true, endDate: true },
        },
        dailyFlows: {
          orderBy: { date: "desc" },
          select: { id: true, date: true, intensity: true },
        },
        cycleInsight: {
          select: {
            avgCycleLength: true,
            avgPeriodLength: true,
            nextPeriodDate: true,
            totalPeriods: true,
            lastPeriodReminderSent: true,
          },
        },
        passkeys: {
          select: {
            id: true,
            deviceName: true,
            createdAt: true,
          },
        },
      },
    });

    if (!user) {
      return jsonError("User not found", 404, rl.headers);
    }

    const exportPayload = {
      exportedAt: new Date().toISOString(),
      service: "Terriva by Vamzeno",
      profile: {
        id: user.id,
        email: user.emailEnc ? decrypt(user.emailEnc) : null,
        name: user.nameEnc ? decrypt(user.nameEnc) : null,
        emailNotifications: user.emailNotifications,
        defaultCycleLength: user.defaultCycleLength,
        defaultPeriodLength: user.defaultPeriodLength,
        consentAcceptedAt: user.consentAcceptedAt?.toISOString() ?? null,
        privacyVersion: user.privacyVersion ?? null,
      },
      cycleInsight: user.cycleInsight
        ? {
            ...user.cycleInsight,
            nextPeriodDate:
              user.cycleInsight.nextPeriodDate?.toISOString() ?? null,
            lastPeriodReminderSent:
              user.cycleInsight.lastPeriodReminderSent?.toISOString() ?? null,
          }
        : null,
      periods: user.periods.map((p) => ({
        id: p.id,
        startDate: p.startDate.toISOString(),
        endDate: p.endDate ? p.endDate.toISOString() : null,
      })),
      dailyFlows: user.dailyFlows.map((f) => ({
        id: f.id,
        date: f.date.toISOString(),
        intensity: f.intensity,
      })),
      passkeys: user.passkeys.map((pk) => ({
        id: pk.id,
        deviceName: pk.deviceName,
        createdAt: pk.createdAt.toISOString(),
      })),
    };

    return new NextResponse(JSON.stringify(exportPayload, null, 2), {
      status: 200,
      headers: {
        ...rl.headers,
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="terriva-data-export.json"`,
      },
    });
  } catch {
    logServerError("user.export");
    return jsonError("Failed to export user data", 500);
  }
}
