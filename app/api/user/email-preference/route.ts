import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";
import { authOptions } from "@/lib/auth";
import { hashEmail } from "@/lib/crypto";
import { revalidateUserData } from "@/lib/userData";
import {
  checkEndpointRateLimit,
  RATE_LIMIT_POLICIES,
  rateLimitExceededResponse,
} from "@/lib/rateLimit";
import {
  parseJsonBody,
  validateEmailPreferenceInput,
} from "@/lib/validation";
import { jsonError, logServerError } from "@/lib/errorHandler";

export async function POST(req: Request) {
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

    const parsedBody = await parseJsonBody(req, 4096);
    if (!parsedBody.ok) {
      return jsonError(parsedBody.error, 400, rl.headers);
    }

    const validated = validateEmailPreferenceInput(parsedBody.data);
    if (!validated.ok) {
      return jsonError(validated.error, 400, rl.headers);
    }

    const updated = await prisma.user.update({
      where: session.user.id
        ? { id: session.user.id }
        : { emailHash: hashEmail(session.user.email) },
      data: { emailNotifications: validated.data.enabled },
      select: { id: true },
    });

    revalidateUserData(updated.id);

    return NextResponse.json({ success: true }, { headers: rl.headers });
  } catch {
    logServerError("user.emailPreference");
    return jsonError("Failed to update email preference", 500);
  }
}
