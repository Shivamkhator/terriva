import { NextRequest, NextResponse, after } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { embedDailyFlow, deleteEmbedding } from "@/lib/embeddings";
import { hashEmail } from "@/lib/crypto";
import { getCachedFlows, revalidateUserData } from "@/lib/userData";
import {
  checkEndpointRateLimit,
  RATE_LIMIT_POLICIES,
  rateLimitExceededResponse,
} from "@/lib/rateLimit";
import {
  parseJsonBody,
  validateFlowCreateInput,
  validateFlowDeleteInput,
} from "@/lib/validation";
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

// GET all flows for current user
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

    const flows = await getCachedFlows(userId);
    return NextResponse.json(flows, { headers: rl.headers });
  } catch {
    logServerError("flows.get");
    return jsonError("Failed to fetch flows", 500);
  }
}

// DELETE a flow by date
export async function DELETE(req: NextRequest) {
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

    const validated = validateFlowDeleteInput(parsedBody.data);
    if (!validated.ok) {
      return jsonError(validated.error, 400, rl.headers);
    }

    const existing = await prisma.dailyFlow.findUnique({
      where: {
        userId_date: {
          userId,
          date: validated.data.date,
        },
      },
      select: { id: true },
    });

    if (!existing) {
      return jsonError("Flow record not found", 404, rl.headers);
    }

    const deletedFlow = await prisma.dailyFlow.delete({
      where: {
        userId_date: {
          userId,
          date: validated.data.date,
        },
      },
      select: { id: true },
    });

    await deleteEmbedding(userId, "flow", deletedFlow.id);

    revalidateUserData(userId);
    return NextResponse.json({ success: true }, { headers: rl.headers });
  } catch {
    logServerError("flows.delete");
    return jsonError("Failed to delete flow", 500);
  }
}

// POST create or update flow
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

    const validated = validateFlowCreateInput(parsedBody.data);
    if (!validated.ok) {
      return jsonError(validated.error, 400, rl.headers);
    }

    const { date, intensity } = validated.data;

    const flow = await prisma.dailyFlow.upsert({
      where: {
        userId_date: {
          userId,
          date,
        },
      },
      update: {
        intensity,
      },
      create: {
        userId,
        date,
        intensity,
      },
    });

    // Embed in the background so saving returns immediately
    after(async () => {
      try {
        await embedDailyFlow(flow);
      } catch {
        logServerError("flows.embedBackground");
      }
    });

    revalidateUserData(userId);
    return NextResponse.json(flow, { headers: rl.headers });
  } catch {
    logServerError("flows.post");
    return jsonError("Failed to save flow", 500);
  }
}
