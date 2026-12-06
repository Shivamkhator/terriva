import { NextResponse } from "next/server";
import { clearPasskeyUnlockCookie } from "@/lib/passkeyCookie";
import {
  checkEndpointRateLimit,
  RATE_LIMIT_POLICIES,
  rateLimitExceededResponse,
} from "@/lib/rateLimit";
import { jsonError, logServerError } from "@/lib/errorHandler";

export async function POST(req: Request) {
  try {
    const rl = checkEndpointRateLimit(req, RATE_LIMIT_POLICIES.dataWrite);
    if (!rl.allowed) {
      return rateLimitExceededResponse(rl);
    }

    const res = NextResponse.json({ success: true }, { headers: rl.headers });
    clearPasskeyUnlockCookie(res);
    return res;
  } catch {
    logServerError("passkey.lock");
    return jsonError("Failed to lock session", 500);
  }
}
