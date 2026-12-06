import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { generateRegistrationOptions } from "@simplewebauthn/server";
import { rpID, rpName } from "@/lib/webauthn";
import { prisma } from "@/lib/prisma";
import {
  checkAuthBackoff,
  RATE_LIMIT_POLICIES,
  rateLimitExceededResponse,
} from "@/lib/rateLimit";
import { jsonError, logServerError } from "@/lib/errorHandler";

function maskEmail(email: string) {
  const [name, domain] = email.split("@");
  return name.slice(0, 2) + "****@" + domain;
}

export async function POST(req: Request) {
  try {
    const preCheck = checkAuthBackoff(req, RATE_LIMIT_POLICIES.authChallenge, null, {
      consumeAttempt: false,
    });
    if (!preCheck.allowed) {
      return rateLimitExceededResponse(
        preCheck,
        "Too many registration attempts. Please wait before trying again.",
      );
    }

    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      checkAuthBackoff(req, RATE_LIMIT_POLICIES.authChallenge, null, {
        consumeAttempt: true,
      });
      return jsonError("Unauthorized", 401);
    }

    const rl = checkAuthBackoff(
      req,
      RATE_LIMIT_POLICIES.authChallenge,
      session.user.id,
      { consumeAttempt: true },
    );
    if (!rl.allowed) {
      return rateLimitExceededResponse(
        rl,
        "Too many registration attempts. Please wait before trying again.",
      );
    }

    const existingPasskeys = await prisma.passkey.findMany({
      where: { userId: session.user.id },
    });

    const options = await generateRegistrationOptions({
      rpName,
      rpID,
      userID: new TextEncoder().encode(session.user.id),
      userName: session.user.email
        ? maskEmail(session.user.email)
        : session.user.id,
      timeout: 60000,
      attestationType: "none",
      authenticatorSelection: {
        userVerification: "required",
        residentKey: "preferred",
      },
      excludeCredentials: existingPasskeys.map((pk) => ({
        id: pk.credentialId,
        type: "public-key",
      })),
    });

    await prisma.passkeyChallenge.deleteMany({
      where: { userId: session.user.id },
    });

    await prisma.passkeyChallenge.create({
      data: {
        userId: session.user.id,
        challenge: options.challenge,
      },
    });

    return NextResponse.json(options, { headers: rl.headers });
  } catch {
    logServerError("passkey.register.options");
    return jsonError("Failed to generate registration options", 500);
  }
}
