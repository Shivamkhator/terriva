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

function isSameUtcDay(a: Date, b: Date) {
  return (
    a.getUTCFullYear() === b.getUTCFullYear() &&
    a.getUTCMonth() === b.getUTCMonth() &&
    a.getUTCDate() === b.getUTCDate()
  );
}

function diffUtcCalendarDays(target: Date, from: Date): number {
  const targetUtc = Date.UTC(
    target.getUTCFullYear(),
    target.getUTCMonth(),
    target.getUTCDate(),
  );
  const fromUtc = Date.UTC(
    from.getUTCFullYear(),
    from.getUTCMonth(),
    from.getUTCDate(),
  );
  return Math.round((targetUtc - fromUtc) / (1000 * 60 * 60 * 24));
}

function verifyCronAuthorization(req: Request): boolean {
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret) {
    return process.env.NODE_ENV !== "production";
  }
  const authHeader = req.headers.get("authorization") ?? "";
  const expected = `Bearer ${cronSecret}`;
  if (authHeader.length !== expected.length) return false;
  return crypto.timingSafeEqual(
    Buffer.from(authHeader),
    Buffer.from(expected),
  );
}

const CRON_BATCH_SIZE = 5;

export async function GET(req: Request) {
  try {
    const rl = checkEndpointRateLimit(req, RATE_LIMIT_POLICIES.cron);
    if (!rl.allowed) return rateLimitExceededResponse(rl);

    if (!verifyCronAuthorization(req)) {
      return jsonError("Unauthorized", 401, rl.headers);
    }

    const today = new Date();
    const windowStart = new Date(
      Date.UTC(
        today.getUTCFullYear(),
        today.getUTCMonth(),
        today.getUTCDate() + 1,
      ),
    );
    const windowEnd = new Date(
      Date.UTC(
        today.getUTCFullYear(),
        today.getUTCMonth(),
        today.getUTCDate() + 3,
        23,
        59,
        59,
        999,
      ),
    );

    const users = await prisma.user.findMany({
      where: {
        emailNotifications: true,
        emailEnc: { not: null },
        cycleInsight: {
          is: {
            nextPeriodDate: {
              gte: windowStart,
              lte: windowEnd,
            },
          },
        },
      },
      select: {
        emailEnc: true,
        nameEnc: true,
        cycleInsight: true,
      },
    });

    const dueUsers = users.filter((user) => {
      const insight = user.cycleInsight;
      if (!insight?.nextPeriodDate) return false;
      if (
        insight.lastPeriodReminderSent &&
        isSameUtcDay(insight.lastPeriodReminderSent, today)
      ) {
        return false;
      }
      return diffUtcCalendarDays(new Date(insight.nextPeriodDate), today) === 2;
    });

    for (let i = 0; i < dueUsers.length; i += CRON_BATCH_SIZE) {
      const batch = dueUsers.slice(i, i + CRON_BATCH_SIZE);
      await Promise.allSettled(
        batch.map(async (user) => {
          const insight = user.cycleInsight;
          if (!insight || !user.emailEnc) return;
          try {
            await sendMail({
              to: decrypt(user.emailEnc),
              subject: "Period Reminder by Terriva",
              html: periodReminderEmail({
                name: user.nameEnc ? decrypt(user.nameEnc) : "there",
                daysLeft: 2,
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
        }),
      );
    }

    return NextResponse.json({ ok: true }, { headers: rl.headers });
  } catch {
    logServerError("cron.periodReminder");
    return jsonError("Failed to process reminders", 500);
  }
}
