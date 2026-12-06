import { NextRequest, NextResponse, after } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { embedDailyFlow, deleteEmbedding } from "@/lib/embeddings";
import { hashEmail } from "@/lib/crypto";
import { getCachedFlows, revalidateUserData } from "@/lib/userData";

async function resolveUserId(session: { user?: { id?: string; email?: string | null } }) {
  if (session.user?.id) return session.user.id;
  if (!session.user?.email) return null;
  const user = await prisma.user.findUnique({
    where: { emailHash: hashEmail(session.user.email) },
    select: { id: true },
  });
  return user?.id ?? null;
}

// GET all flows for current user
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

    const flows = await getCachedFlows(userId);
    return NextResponse.json(flows);
  } catch (error) {
    console.error("Error fetching flows:", error);
    return NextResponse.json({ error: "Failed to fetch flows" }, { status: 500 });
  }
}

// DELETE a flow by date
export async function DELETE(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const userId = await resolveUserId(session);
    if (!userId) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    const { date } = await req.json();

    const deletedFlow = await prisma.dailyFlow.delete({
      where: {
        userId_date: {
          userId,
          date: new Date(date),
        },
      },
      select: { id: true },
    });

    await deleteEmbedding(userId, "flow", deletedFlow.id);

    revalidateUserData(userId);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error deleting flow:", error);
    return NextResponse.json({ error: "Failed to delete flow" }, { status: 500 });
  }
}

// POST create or update flow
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

    const { date, intensity } = await req.json();

    const flow = await prisma.dailyFlow.upsert({
      where: {
        userId_date: {
          userId,
          date: new Date(date),
        },
      },
      update: {
        intensity,
      },
      create: {
        userId,
        date: new Date(date),
        intensity,
      },
    });

    // Embed in the background so saving returns immediately
    after(async () => {
      try {
        await embedDailyFlow(flow);
      } catch (err) {
        console.error("Background flow embedding failed:", err);
      }
    });

    revalidateUserData(userId);
    return NextResponse.json(flow);
  } catch (error) {
    console.error("Error saving flow:", error);
    return NextResponse.json({ error: "Failed to save flow" }, { status: 500 });
  }
}
