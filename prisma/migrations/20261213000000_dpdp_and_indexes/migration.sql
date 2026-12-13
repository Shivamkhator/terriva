-- Add DPDP consent tracking fields on User
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "consentAcceptedAt" TIMESTAMP(3);
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "privacyVersion" TEXT;

-- Add composite descending indexes for fast period and daily flow history queries
CREATE INDEX IF NOT EXISTS "Period_userId_startDate_idx" ON "Period"("userId", "startDate" DESC);
CREATE INDEX IF NOT EXISTS "DailyFlow_userId_date_idx" ON "DailyFlow"("userId", "date" DESC);
