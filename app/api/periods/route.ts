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

async function resolveUserId(session: { user?: { id?: string; email?: string | null } }) {
  if (session.user?.id) return session.user.id;
  if (!session.user?.email) return null;
  const user = await prisma.user.findUnique({
    where: { emailHash: hashEmail(session.user.email) },
    select: { id: true },
  });
  return user?.id ?? null;
}

// GET all periods for current user
export async function GET() {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const userId = await resolveUserId(session);
    if (!userId) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    const periods = await getCachedPeriods(userId);
    return NextResponse.json(periods);
  } catch (error) {
    console.error("Error fetching periods:", error);
    return NextResponse.json({ error: "Failed to fetch periods" }, { status: 500 });
  }
}

// POST create new period
export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const userId = await resolveUserId(session);
    if (!userId) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    const [{ startDate, endDate }, userPrefs] = await Promise.all([
      req.json(),
      getCachedUserPreferences(userId),
    ]);
    const start = new Date(startDate);

    const period = await prisma.period.upsert({
      where: {
        userId_startDate: {
          userId,
          startDate: start,
        },
      },
      update: {
        endDate: endDate ? new Date(endDate) : null,
      },
      create: {
        userId,
        startDate: start,
        endDate: endDate ? new Date(endDate) : null,
      },
    });

    // Embed in the background so saving returns immediately
    after(async () => {
      try {
        await embedPeriodData(period);
      } catch (err) {
        console.error("Background period embedding failed:", err);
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
    return NextResponse.json(period);
  } catch (error) {
    console.error("Error creating period:", error);
    return NextResponse.json({ error: "Failed to create period" }, { status: 500 });
  }
}
