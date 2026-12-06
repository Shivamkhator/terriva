import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { verifyRegistrationResponse } from "@simplewebauthn/server";
import { rpID, origin } from "@/lib/webauthn";
import { prisma } from "@/lib/prisma";
import { setPasskeyUnlockCookie } from "@/lib/passkeyCookie";
import { revalidateUserData } from "@/lib/userData";
import {
  checkAuthBackoff,
  RATE_LIMIT_POLICIES,
  rateLimitExceededResponse,
  recordAuthFailure,
  resetAuthBackoff,
} from "@/lib/rateLimit";
import {
  parseJsonBody,
  validatePasskeyRegisterVerifyInput,
} from "@/lib/validation";
import { jsonError, logServerError } from "@/lib/errorHandler";

export async function POST(req: Request) {
  try {
    const preCheck = checkAuthBackoff(req, RATE_LIMIT_POLICIES.authVerify, null, {
      consumeAttempt: false,
    });
    if (!preCheck.allowed) {
      return rateLimitExceededResponse(
        preCheck,
        "Too many verification attempts. Please wait before trying again.",
      );
    }

    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      recordAuthFailure(req, RATE_LIMIT_POLICIES.authVerify, null);
      return jsonError("Unauthorized", 401);
    }

    const accountCheck = checkAuthBackoff(
      req,
      RATE_LIMIT_POLICIES.authVerify,
      session.user.id,
      { consumeAttempt: false },
    );
    if (!accountCheck.allowed) {
      return rateLimitExceededResponse(
        accountCheck,
        "Too many verification attempts. Please wait before trying again.",
      );
    }

    const parsedBody = await parseJsonBody(req, 64 * 1024);
    if (!parsedBody.ok) {
      recordAuthFailure(req, RATE_LIMIT_POLICIES.authVerify, session.user.id);
      return jsonError("Invalid request payload", 400);
    }

    const validated = validatePasskeyRegisterVerifyInput(parsedBody.data);
    if (!validated.ok) {
      recordAuthFailure(req, RATE_LIMIT_POLICIES.authVerify, session.user.id);
      return jsonError("Invalid passkey registration payload", 400);
    }

    const { payload, deviceName } = validated.data;

    const challengeRecord = await prisma.passkeyChallenge.findUnique({
      where: { userId: session.user.id },
    });

    if (!challengeRecord) {
      recordAuthFailure(req, RATE_LIMIT_POLICIES.authVerify, session.user.id);
      return jsonError("Challenge not found", 400);
    }

    const verification = await verifyRegistrationResponse({
      response: payload,
      expectedChallenge: challengeRecord.challenge,
      expectedOrigin: origin,
      expectedRPID: rpID,
      requireUserVerification: true,
    });

    if (verification.verified && verification.registrationInfo) {
      const { credential } = verification.registrationInfo;
      await prisma.passkey.create({
        data: {
          userId: session.user.id,
          credentialId: credential.id,
          publicKey: Buffer.from(credential.publicKey).toString("base64url"),
          counter: credential.counter,
          transports: credential.transports
            ? JSON.stringify(credential.transports)
            : null,
          deviceName: deviceName || "Unknown Device",
        },
      });

      await prisma.passkeyChallenge.delete({
        where: { userId: session.user.id },
      });

      resetAuthBackoff(req, RATE_LIMIT_POLICIES.authVerify, session.user.id);
      revalidateUserData(session.user.id);

      const res = NextResponse.json({ success: true });
      setPasskeyUnlockCookie(res, session.user.id);
      return res;
    }

    recordAuthFailure(req, RATE_LIMIT_POLICIES.authVerify, session.user.id);
    return jsonError("Verification failed", 400);
  } catch {
    logServerError("passkey.register.verify");
    return jsonError("Failed to verify registration", 500);
  }
}
