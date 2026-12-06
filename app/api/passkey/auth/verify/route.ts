import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { verifyAuthenticationResponse } from "@simplewebauthn/server";
import { prisma } from "@/lib/prisma";
import { resolveExistingUserId } from "@/lib/userData";
import { rpID, origin } from "@/lib/webauthn";
import { setPasskeyUnlockCookie } from "@/lib/passkeyCookie";
import {
  checkAuthBackoff,
  RATE_LIMIT_POLICIES,
  rateLimitExceededResponse,
  recordAuthFailure,
  resetAuthBackoff,
} from "@/lib/rateLimit";
import {
  parseJsonBody,
  validatePasskeyAuthVerifyInput,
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
    const userId = await resolveExistingUserId(session);
    if (!userId) {
      recordAuthFailure(req, RATE_LIMIT_POLICIES.authVerify, null);
      return jsonError("Unauthorized", 401);
    }

    const accountCheck = checkAuthBackoff(
      req,
      RATE_LIMIT_POLICIES.authVerify,
      userId,
      { consumeAttempt: false },
    );
    if (!accountCheck.allowed) {
      return rateLimitExceededResponse(
        accountCheck,
        "Too many verification attempts. Please wait before trying again.",
      );
    }

    const parsedBody = await parseJsonBody(req, 32 * 1024);
    if (!parsedBody.ok) {
      recordAuthFailure(req, RATE_LIMIT_POLICIES.authVerify, userId);
      return jsonError("Invalid request payload", 400);
    }

    const validated = validatePasskeyAuthVerifyInput(parsedBody.data);
    if (!validated.ok) {
      recordAuthFailure(req, RATE_LIMIT_POLICIES.authVerify, userId);
      return jsonError("Invalid passkey payload", 400);
    }

    const assertion = validated.data;

    const [challengeRecord, passkey] = await Promise.all([
      prisma.passkeyChallenge.findUnique({ where: { userId } }),
      prisma.passkey.findUnique({ where: { credentialId: assertion.id } }),
    ]);

    if (!challengeRecord || !passkey || passkey.userId !== userId) {
      recordAuthFailure(req, RATE_LIMIT_POLICIES.authVerify, userId);
      return jsonError("Invalid passkey or challenge", 400);
    }

    const verification = await verifyAuthenticationResponse({
      response: assertion,
      expectedChallenge: challengeRecord.challenge,
      expectedOrigin: origin,
      expectedRPID: rpID,
      credential: {
        id: passkey.credentialId,
        publicKey: Buffer.from(passkey.publicKey, "base64url"),
        counter: passkey.counter,
      },
    });

    if (verification.verified) {
      await prisma.passkey.update({
        where: { credentialId: passkey.credentialId },
        data: { counter: verification.authenticationInfo.newCounter },
      });

      await prisma.passkeyChallenge.delete({
        where: { userId },
      });

      resetAuthBackoff(req, RATE_LIMIT_POLICIES.authVerify, userId);

      const res = NextResponse.json({ success: true });
      setPasskeyUnlockCookie(res, userId);
      return res;
    }

    recordAuthFailure(req, RATE_LIMIT_POLICIES.authVerify, userId);
    return jsonError("Passkey verification failed", 400);
  } catch {
    logServerError("passkey.auth.verify");
    return jsonError("Failed to verify passkey", 500);
  }
}
