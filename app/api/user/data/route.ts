import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { hashEmail } from "@/lib/crypto";
import { revalidateUserData } from "@/lib/userData";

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

export async function DELETE() {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const userId = await resolveUserId(session);
    if (!userId) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    await prisma.$transaction([
      prisma.embedding.deleteMany({ where: { userId } }),
      prisma.cycleInsight.deleteMany({ where: { userId } }),
      prisma.dailyFlow.deleteMany({ where: { userId } }),
      prisma.period.deleteMany({ where: { userId } }),
    ]);

    revalidateUserData(userId);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error deleting user cycle data:", error);
    return NextResponse.json(
      { error: "Failed to delete cycle data" },
      { status: 500 },
    );
  }
}
