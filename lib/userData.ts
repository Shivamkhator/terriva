import "server-only";
import { cache } from "react";
import { prisma } from "@/lib/prisma";
import { hashEmail } from "@/lib/crypto";

function getHistoryWindowStart(): Date {
  const d = new Date();
  d.setUTCFullYear(d.getUTCFullYear() - 1);
  d.setUTCHours(0, 0, 0, 0);
  return d;
}

export type SerializedPeriod = {
  id: string;
  userId: string;
  startDate: string;
  endDate: string | null;
};

export type SerializedFlow = {
  id: string;
  userId: string;
  date: string;
  intensity: number;
};

export type SerializedCycleInsight = {
  id: string;
  userId: string;
  avgCycleLength: number | null;
  avgPeriodLength: number | null;
  nextPeriodDate: string | null;
  totalPeriods: number;
  lastPeriodReminderSent: string | null;
} | null;

export type UserPreferences = {
  emailNotifications: boolean;
  defaultCycleLength: number;
  defaultPeriodLength: number;
};

/**
 * Verifies the user exists in PostgreSQL (resolving by id or emailHash) so
 * stale JWT cookies cannot trigger foreign-key constraint errors.
 */
export async function resolveExistingUserId(session: {
  user?: { id?: string; email?: string | null };
} | null): Promise<string | null> {
  if (!session?.user) return null;

  if (session.user.id) {
    const byId = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { id: true },
    });
    if (byId) return byId.id;
  }

  if (session.user.email) {
    const byEmail = await prisma.user.findUnique({
      where: { emailHash: hashEmail(session.user.email) },
      select: { id: true },
    });
    if (byEmail) return byEmail.id;
  }

  return null;
}

export const getCachedPeriods = cache(
  async (userId: string): Promise<SerializedPeriod[]> => {
    const periods = await prisma.period.findMany({
      where: { userId, startDate: { gte: getHistoryWindowStart() } },
      orderBy: { startDate: "desc" },
    });
    return periods.map((p) => ({
      id: p.id,
      userId: p.userId,
      startDate: p.startDate.toISOString(),
      endDate: p.endDate ? p.endDate.toISOString() : null,
    }));
  },
);

export const getCachedFlows = cache(
  async (userId: string): Promise<SerializedFlow[]> => {
    const flows = await prisma.dailyFlow.findMany({
      where: { userId, date: { gte: getHistoryWindowStart() } },
      orderBy: { date: "desc" },
    });
    return flows.map((f) => ({
      id: f.id,
      userId: f.userId,
      date: f.date.toISOString(),
      intensity: f.intensity,
    }));
  },
);

export const getCachedInsights = cache(
  async (userId: string): Promise<SerializedCycleInsight> => {
    const insight = await prisma.cycleInsight.findUnique({
      where: { userId },
    });
    if (!insight) return null;
    return {
      id: insight.id,
      userId: insight.userId,
      avgCycleLength: insight.avgCycleLength,
      avgPeriodLength: insight.avgPeriodLength,
      nextPeriodDate: insight.nextPeriodDate
        ? insight.nextPeriodDate.toISOString()
        : null,
      totalPeriods: insight.totalPeriods,
      lastPeriodReminderSent: insight.lastPeriodReminderSent
        ? insight.lastPeriodReminderSent.toISOString()
        : null,
    };
  },
);

export const getCachedUserPreferences = cache(
  async (userId: string): Promise<UserPreferences | null> => {
    return prisma.user.findUnique({
      where: { id: userId },
      select: {
        emailNotifications: true,
        defaultCycleLength: true,
        defaultPeriodLength: true,
      },
    });
  },
);

export const getCachedPasskeyCount = cache(
  async (userId: string): Promise<number> => {
    return prisma.passkey.count({ where: { userId } });
  },
);

export const getCachedFlowCount = cache(
  async (userId: string): Promise<number> => {
    return prisma.dailyFlow.count({ where: { userId } });
  },
);

export interface UserPageBundle {
  exists: boolean;
  periods?: SerializedPeriod[];
  flows?: SerializedFlow[];
  insights?: SerializedCycleInsight;
  preferences?: UserPreferences;
  passkeyCount?: number;
  flowCount?: number;
}

/**
 * Fetches all requested data for a page in a single Prisma query so serverless
 * functions do not open 4-5 concurrent pooler connections per page load.
 */
export async function getUserPageBundle(
  userId: string,
  options: {
    includePeriods?: boolean;
    includeFlows?: boolean;
    includeInsights?: boolean;
    includePreferences?: boolean;
    includeCounts?: boolean;
  },
): Promise<UserPageBundle> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      ...(options.includePreferences
        ? {
            emailNotifications: true,
            defaultCycleLength: true,
            defaultPeriodLength: true,
          }
        : {}),
      ...(options.includePeriods
        ? {
            periods: {
              where: { startDate: { gte: getHistoryWindowStart() } },
              orderBy: { startDate: "desc" },
            },
          }
        : {}),
      ...(options.includeFlows
        ? {
            dailyFlows: {
              where: { date: { gte: getHistoryWindowStart() } },
              orderBy: { date: "desc" },
            },
          }
        : {}),
      ...(options.includeInsights
        ? {
            cycleInsight: true,
          }
        : {}),
      ...(options.includeCounts
        ? {
            _count: {
              select: {
                passkeys: true,
                dailyFlows: true,
              },
            },
          }
        : {}),
    },
  });

  if (!user) {
    return { exists: false };
  }

  return {
    exists: true,
    ...(options.includePeriods && Array.isArray(user.periods)
      ? {
          periods: user.periods.map((p) => ({
            id: p.id,
            userId: p.userId,
            startDate: p.startDate.toISOString(),
            endDate: p.endDate ? p.endDate.toISOString() : null,
          })),
        }
      : {}),
    ...(options.includeFlows && Array.isArray(user.dailyFlows)
      ? {
          flows: user.dailyFlows.map((f) => ({
            id: f.id,
            userId: f.userId,
            date: f.date.toISOString(),
            intensity: f.intensity,
          })),
        }
      : {}),
    ...(options.includeInsights
      ? {
          insights: user.cycleInsight
            ? {
                id: user.cycleInsight.id,
                userId: user.cycleInsight.userId,
                avgCycleLength: user.cycleInsight.avgCycleLength,
                avgPeriodLength: user.cycleInsight.avgPeriodLength,
                nextPeriodDate: user.cycleInsight.nextPeriodDate
                  ? user.cycleInsight.nextPeriodDate.toISOString()
                  : null,
                totalPeriods: user.cycleInsight.totalPeriods,
                lastPeriodReminderSent: user.cycleInsight.lastPeriodReminderSent
                  ? user.cycleInsight.lastPeriodReminderSent.toISOString()
                  : null,
              }
            : null,
        }
      : {}),
    ...(options.includePreferences
      ? {
          preferences: {
            emailNotifications: Boolean(user.emailNotifications),
            defaultCycleLength: user.defaultCycleLength ?? 28,
            defaultPeriodLength: user.defaultPeriodLength ?? 5,
          },
        }
      : {}),
    ...(options.includeCounts && user._count
      ? {
          passkeyCount: user._count.passkeys,
          flowCount: user._count.dailyFlows,
        }
      : {}),
  };
}
