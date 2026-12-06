import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { generateAuthenticationOptions } from "@simplewebauthn/server";
import { prisma } from "@/lib/prisma";
import { resolveExistingUserId } from "@/lib/userData";
import { rpID } from "@/lib/webauthn";
import {
  checkAuthBackoff,
  RATE_LIMIT_POLICIES,
  rateLimitExceededResponse,
} from "@/lib/rateLimit";
import { jsonError, logServerError } from "@/lib/errorHandler";

export async function POST(req: Request) {
  try {
    const preCheck = checkAuthBackoff(req, RATE_LIMIT_POLICIES.authChallenge, null, {
      consumeAttempt: false,
    });
    if (!preCheck.allowed) {
      return rateLimitExceededResponse(
        preCheck,
        "Too many authentication attempts. Please wait before trying again.",
      );
    }

    const session = await getServerSession(authOptions);
    const userId = await resolveExistingUserId(session);
    if (!userId) {
      checkAuthBackoff(req, RATE_LIMIT_POLICIES.authChallenge, null, {
        consumeAttempt: true,
      });
      return jsonError("Unauthorized", 401);
    }

    const rl = checkAuthBackoff(
      req,
      RATE_LIMIT_POLICIES.authChallenge,
      userId,
      { consumeAttempt: true },
    );
    if (!rl.allowed) {
      return rateLimitExceededResponse(
        rl,
        "Too many authentication attempts. Please wait before trying again.",
      );
    }

    const userPasskeys = await prisma.passkey.findMany({
      where: { userId },
    });

    if (userPasskeys.length === 0) {
      return jsonError("No passkeys found", 400);
    }

    const options = await generateAuthenticationOptions({
      rpID,
      allowCredentials: userPasskeys.map((pk) => ({
        id: pk.credentialId,
        type: "public-key",
        transports: pk.transports ? JSON.parse(pk.transports) : undefined,
      })),
      userVerification: "required",
    });

    await prisma.passkeyChallenge.upsert({
      where: { userId },
      update: { challenge: options.challenge },
      create: { userId, challenge: options.challenge },
    });

    return NextResponse.json(options, { headers: rl.headers });
  } catch {
    logServerError("passkey.auth.options");
    return jsonError("Failed to generate authentication options", 500);
  }
}
