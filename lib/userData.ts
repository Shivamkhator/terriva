import "server-only";
import { unstable_cache, revalidateTag } from "next/cache";
import { prisma } from "@/lib/prisma";

export const userDataTag = (userId: string) => `user-data-${userId}`;

export function revalidateUserData(userId: string) {
  revalidateTag(userDataTag(userId), { expire: 0 });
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

export async function getCachedPeriods(
  userId: string,
): Promise<SerializedPeriod[]> {
  return unstable_cache(
    async () => {
      const periods = await prisma.period.findMany({
        where: { userId },
        orderBy: { startDate: "desc" },
      });
      return periods.map((p) => ({
        id: p.id,
        userId: p.userId,
        startDate: p.startDate.toISOString(),
        endDate: p.endDate ? p.endDate.toISOString() : null,
      }));
    },
    ["periods", userId],
    { tags: [userDataTag(userId)], revalidate: 300 },
  )();
}

export async function getCachedFlows(
  userId: string,
): Promise<SerializedFlow[]> {
  return unstable_cache(
    async () => {
      const flows = await prisma.dailyFlow.findMany({
        where: { userId },
        orderBy: { date: "desc" },
      });
      return flows.map((f) => ({
        id: f.id,
        userId: f.userId,
        date: f.date.toISOString(),
        intensity: f.intensity,
      }));
    },
    ["flows", userId],
    { tags: [userDataTag(userId)], revalidate: 300 },
  )();
}

export async function getCachedInsights(
  userId: string,
): Promise<SerializedCycleInsight> {
  return unstable_cache(
    async () => {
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
    ["insights", userId],
    { tags: [userDataTag(userId)], revalidate: 300 },
  )();
}

export async function getCachedUserPreferences(
  userId: string,
): Promise<UserPreferences | null> {
  return unstable_cache(
    async () => {
      return prisma.user.findUnique({
        where: { id: userId },
        select: {
          emailNotifications: true,
          defaultCycleLength: true,
          defaultPeriodLength: true,
        },
      });
    },
    ["user-prefs", userId],
    { tags: [userDataTag(userId)], revalidate: 300 },
  )();
}

export async function getCachedPasskeyCount(userId: string): Promise<number> {
  return unstable_cache(
    async () => {
      return prisma.passkey.count({ where: { userId } });
    },
    ["passkey-count", userId],
    { tags: [userDataTag(userId)], revalidate: 300 },
  )();
}

export async function getCachedFlowCount(userId: string): Promise<number> {
  return unstable_cache(
    async () => {
      return prisma.dailyFlow.count({ where: { userId } });
    },
    ["flow-count", userId],
    { tags: [userDataTag(userId)], revalidate: 300 },
  )();
}
