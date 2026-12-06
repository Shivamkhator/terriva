import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getServerSession } from "next-auth"
import { authOptions } from "@/lib/auth"
import { calculateInsights } from "@/lib/cycleInsights"
import { deleteEmbedding } from "@/lib/embeddings"
import { revalidateUserData } from "@/lib/userData"

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params  // ✅ THIS FIXES EVERYTHING

  const session = await getServerSession(authOptions)

  if (!session?.user?.email) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  try {
    const period = await prisma.period.findUnique({
      where: { id },
    })

    if (!period) {
      return NextResponse.json({ error: "Period not found" }, { status: 404 })
    }

    if (period.userId !== session.user.id) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 })
    }

    await Promise.all([
      prisma.period.delete({
        where: { id },
      }),
      deleteEmbedding(session.user.id, "period", id),
    ])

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


    revalidateUserData(session.user.id)

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Error deleting period:", error)
    return NextResponse.json(
      { error: "Failed to delete period" },
      { status: 500 }
    )
  }
}
