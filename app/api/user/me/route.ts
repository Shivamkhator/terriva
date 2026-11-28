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

export async function GET() {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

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
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    return NextResponse.json(user);
  } catch (error) {
    console.error("Error fetching user profile:", error);
    return NextResponse.json(
      { error: "Failed to fetch user profile" },
      { status: 500 },
    );
  }
}

export async function PATCH(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const defaultCycleLength = Number(body.defaultCycleLength);
    const defaultPeriodLength = Number(body.defaultPeriodLength);

    if (
      !Number.isInteger(defaultCycleLength) ||
      defaultCycleLength < 15 ||
      defaultCycleLength > 60
    ) {
      return NextResponse.json(
        { error: "Cycle length must be between 15 and 60 days." },
        { status: 400 },
      );
    }

    if (
      !Number.isInteger(defaultPeriodLength) ||
      defaultPeriodLength < 1 ||
      defaultPeriodLength > 15
    ) {
      return NextResponse.json(
        { error: "Period length must be between 1 and 15 days." },
        { status: 400 },
      );
    }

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

    return NextResponse.json({
      emailNotifications: updatedUser.emailNotifications,
      defaultCycleLength: updatedUser.defaultCycleLength,
      defaultPeriodLength: updatedUser.defaultPeriodLength,
    });
  } catch (error) {
    console.error("Error updating user preferences:", error);
    return NextResponse.json(
      { error: "Failed to update preferences" },
      { status: 500 },
    );
  }
}
