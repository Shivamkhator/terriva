import crypto from "crypto";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { sendMail } from "@/lib/mailer";
import { periodReminderEmail } from "@/lib/emailTemplates";
import { decrypt } from "@/lib/crypto";
import {
  checkEndpointRateLimit,
  RATE_LIMIT_POLICIES,
  rateLimitExceededResponse,
} from "@/lib/rateLimit";
import { jsonError, logServerError } from "@/lib/errorHandler";

function isSameDay(a: Date, b: Date) {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function verifyCronAuthorization(req: Request): boolean {
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret) return true;
  const authHeader = req.headers.get("authorization") ?? "";
  const expected = `Bearer ${cronSecret}`;
  if (authHeader.length !== expected.length) return false;
  return crypto.timingSafeEqual(
    Buffer.from(authHeader),
    Buffer.from(expected),
  );
}

export async function GET(req: Request) {
  try {
    const rl = checkEndpointRateLimit(req, RATE_LIMIT_POLICIES.cron);
    if (!rl.allowed) return rateLimitExceededResponse(rl);

    if (!verifyCronAuthorization(req)) {
      return jsonError("Unauthorized", 401, rl.headers);
    }

    const today = new Date();
    const users = await prisma.user.findMany({
      where: {
        emailNotifications: true,
        emailEnc: { not: null },
        cycleInsight: { isNot: null },
      },
      select: {
        emailEnc: true,
        nameEnc: true,
        cycleInsight: true,
      },
    });

    for (const user of users) {
      const insight = user.cycleInsight;
      if (!insight) continue;

      const { nextPeriodDate, lastPeriodReminderSent } = insight;
      if (!nextPeriodDate) continue;

      // Idempotency guard
      if (
        lastPeriodReminderSent &&
        isSameDay(lastPeriodReminderSent, today)
      ) {
        continue;
      }

      const daysLeft = Math.ceil(
        (new Date(nextPeriodDate).getTime() - Date.now()) /
          (1000 * 60 * 60 * 24),
      );

      if (daysLeft === 2) {
        try {
          await sendMail({
            to: decrypt(user.emailEnc!),
            subject: "Period Reminder by Terriva",
            html: periodReminderEmail({
              name: user.nameEnc ? decrypt(user.nameEnc) : "there",
              daysLeft,
            }),
          });

          await prisma.cycleInsight.updateMany({
            where: {
              userId: insight.userId,
            },
            data: {
              lastPeriodReminderSent: today,
            },
          });
        } catch {
          logServerError("cron.periodReminder.dispatch");
        }
      }
    }

    return NextResponse.json({ ok: true }, { headers: rl.headers });
  } catch {
    logServerError("cron.periodReminder");
    return jsonError("Failed to process reminders", 500);
  }
}
