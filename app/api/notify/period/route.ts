import crypto from "crypto";
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { sendMail } from "@/lib/mailer";
import { periodReminderEmail } from "@/lib/emailTemplates";
import {
  checkEndpointRateLimit,
  RATE_LIMIT_POLICIES,
  rateLimitExceededResponse,
} from "@/lib/rateLimit";
import { parseJsonBody, validateNotifyPeriodInput } from "@/lib/validation";
import { jsonError, logServerError } from "@/lib/errorHandler";

function isValidCronBearer(req: Request): boolean {
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret) return false;
  const authHeader = req.headers.get("authorization") ?? "";
  const expected = `Bearer ${cronSecret}`;
  if (authHeader.length !== expected.length) return false;
  return crypto.timingSafeEqual(
    Buffer.from(authHeader),
    Buffer.from(expected),
  );
}

export async function POST(req: Request) {
  try {
    const hasCronAuth = isValidCronBearer(req);
    const session = hasCronAuth ? null : await getServerSession(authOptions);

    if (!hasCronAuth && !session?.user?.email) {
      const rl = checkEndpointRateLimit(req, RATE_LIMIT_POLICIES.emailSend);
      if (!rl.allowed) return rateLimitExceededResponse(rl);
      return jsonError("Unauthorized", 401);
    }

    const accountKey = hasCronAuth
      ? "cron-internal"
      : (session?.user?.id ?? session?.user?.email ?? null);
    const rl = checkEndpointRateLimit(
      req,
      RATE_LIMIT_POLICIES.emailSend,
      accountKey,
    );
    if (!rl.allowed) return rateLimitExceededResponse(rl);

    const parsedBody = await parseJsonBody(req, 8192);
    if (!parsedBody.ok) {
      return jsonError(parsedBody.error, 400, rl.headers);
    }

    const validated = validateNotifyPeriodInput(parsedBody.data);
    if (!validated.ok) {
      return jsonError(validated.error, 400, rl.headers);
    }

    const { email, name, daysLeft } = validated.data;

    // Prevent authenticated users from using this endpoint to email other addresses
    if (
      !hasCronAuth &&
      session?.user?.email &&
      email.toLowerCase() !== session.user.email.toLowerCase()
    ) {
      return jsonError("Forbidden", 403, rl.headers);
    }

    await sendMail({
      to: email,
      subject: "Period Reminder from Terriva",
      html: periodReminderEmail({ name, daysLeft }),
    });

    return NextResponse.json({ success: true }, { headers: rl.headers });
  } catch {
    logServerError("notify.period");
    return jsonError("Failed to send notification", 500);
  }
}
