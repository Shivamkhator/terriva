import "server-only";
import crypto from "crypto";
import { NextResponse } from "next/server";

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAt: number; // epoch ms
  retryAfterSeconds: number;
  headers: Record<string, string>;
}

interface WindowEntry {
  timestamps: number[];
  lastSeen: number;
}

interface BackoffEntry {
  attempts: number;
  windowStart: number;
  violations: number;
  blockedUntil: number;
  lastAttemptAt: number;
}

interface RateLimitStore {
  windows: Map<string, WindowEntry>;
  backoffs: Map<string, BackoffEntry>;
  lastPruneAt: number;
}

const MAX_STORE_ENTRIES = 10_000;
const PRUNE_INTERVAL_MS = 5 * 60 * 1000;
const MAX_ENTRY_IDLE_MS = 60 * 60 * 1000;

const globalForRateLimit = globalThis as unknown as {
  __terrivaRateLimitStore?: RateLimitStore;
};

function getStore(): RateLimitStore {
  if (!globalForRateLimit.__terrivaRateLimitStore) {
    globalForRateLimit.__terrivaRateLimitStore = {
      windows: new Map(),
      backoffs: new Map(),
      lastPruneAt: Date.now(),
    };
  }
  const store = globalForRateLimit.__terrivaRateLimitStore;
  const now = Date.now();
  if (
    now - store.lastPruneAt > PRUNE_INTERVAL_MS ||
    store.windows.size + store.backoffs.size > MAX_STORE_ENTRIES
  ) {
    pruneStore(store, now);
  }
  return store;
}

function pruneStore(store: RateLimitStore, now: number): void {
  store.lastPruneAt = now;
  for (const [key, entry] of store.windows.entries()) {
    if (now - entry.lastSeen > MAX_ENTRY_IDLE_MS) {
      store.windows.delete(key);
    }
  }
  for (const [key, entry] of store.backoffs.entries()) {
    if (
      now - entry.lastAttemptAt > MAX_ENTRY_IDLE_MS &&
      now > entry.blockedUntil
    ) {
      store.backoffs.delete(key);
    }
  }
}

/**
 * Extracts a normalized client IP address from request headers.
 */
export function getClientIp(req: Request): string {
  const candidates = [
    req.headers.get("x-forwarded-for")?.split(",")[0],
    req.headers.get("x-real-ip"),
    req.headers.get("cf-connecting-ip"),
  ];

  for (const raw of candidates) {
    if (!raw) continue;
    const trimmed = raw.trim();
    if (
      trimmed.length > 0 &&
      trimmed.length <= 64 &&
      /^[a-fA-F0-9.:]+$/.test(trimmed)
    ) {
      return trimmed;
    }
  }

  return "unknown";
}

/**
 * Hashes an account identifier (email or userId) so PII is never stored in
 * rate-limiter keys.
 */
export function hashRateLimitKey(value: string): string {
  return crypto
    .createHash("sha256")
    .update(value.trim().toLowerCase())
    .digest("hex")
    .slice(0, 32);
}

function buildHeaders(
  limit: number,
  remaining: number,
  resetAt: number,
  retryAfterSeconds?: number,
): Record<string, string> {
  const headers: Record<string, string> = {
    "X-RateLimit-Limit": String(limit),
    "X-RateLimit-Remaining": String(Math.max(0, remaining)),
    "X-RateLimit-Reset": String(Math.ceil(resetAt / 1000)),
  };
  if (retryAfterSeconds !== undefined && retryAfterSeconds > 0) {
    headers["Retry-After"] = String(retryAfterSeconds);
  }
  return headers;
}

export interface SlidingWindowPolicy {
  prefix: string;
  ipLimit: number;
  accountLimit?: number;
  windowMs: number;
}

function consumeSlidingWindow(
  key: string,
  limit: number,
  windowMs: number,
  now: number,
): { allowed: boolean; remaining: number; resetAt: number } {
  const store = getStore();
  const cutoff = now - windowMs;
  const existing = store.windows.get(key);
  const timestamps = existing
    ? existing.timestamps.filter((ts) => ts > cutoff)
    : [];

  if (timestamps.length >= limit) {
    const oldest = timestamps[0] ?? now;
    const resetAt = oldest + windowMs;
    store.windows.set(key, { timestamps, lastSeen: now });
    return { allowed: false, remaining: 0, resetAt };
  }

  timestamps.push(now);
  store.windows.set(key, { timestamps, lastSeen: now });
  const oldest = timestamps[0] ?? now;
  return {
    allowed: true,
    remaining: Math.max(0, limit - timestamps.length),
    resetAt: oldest + windowMs,
  };
}

/**
 * Applies sliding-window rate limiting using per-IP and optional per-account
 * limits. Rejects if either bucket is exhausted.
 */
export function checkEndpointRateLimit(
  req: Request,
  policy: SlidingWindowPolicy,
  accountIdentifier?: string | null,
): RateLimitResult {
  const now = Date.now();
  const ip = getClientIp(req);
  const ipResult = consumeSlidingWindow(
    `${policy.prefix}:ip:${ip}`,
    policy.ipLimit,
    policy.windowMs,
    now,
  );

  let effectiveLimit = policy.ipLimit;
  let effectiveRemaining = ipResult.remaining;
  let effectiveResetAt = ipResult.resetAt;
  let allowed = ipResult.allowed;

  if (accountIdentifier && policy.accountLimit) {
    const acctHash = hashRateLimitKey(accountIdentifier);
    const acctResult = consumeSlidingWindow(
      `${policy.prefix}:acct:${acctHash}`,
      policy.accountLimit,
      policy.windowMs,
      now,
    );

    if (!acctResult.allowed) {
      allowed = false;
      effectiveResetAt = Math.max(effectiveResetAt, acctResult.resetAt);
    }
    if (acctResult.remaining < effectiveRemaining) {
      effectiveRemaining = acctResult.remaining;
      effectiveLimit = policy.accountLimit;
    }
  }

  const retryAfterSeconds = allowed
    ? 0
    : Math.max(1, Math.ceil((effectiveResetAt - now) / 1000));

  return {
    allowed,
    limit: effectiveLimit,
    remaining: effectiveRemaining,
    resetAt: effectiveResetAt,
    retryAfterSeconds,
    headers: buildHeaders(
      effectiveLimit,
      effectiveRemaining,
      effectiveResetAt,
      allowed ? undefined : retryAfterSeconds,
    ),
  };
}

export interface AuthBackoffPolicy {
  prefix: string;
  ipMaxAttempts: number;
  accountMaxAttempts: number;
  windowMs: number;
  baseBackoffMs: number;
  maxBackoffMs: number;
  decayMs: number;
}

function getOrResetBackoffEntry(
  store: RateLimitStore,
  key: string,
  policy: AuthBackoffPolicy,
  now: number,
): BackoffEntry {
  const existing = store.backoffs.get(key);
  if (!existing) {
    return {
      attempts: 0,
      windowStart: now,
      violations: 0,
      blockedUntil: 0,
      lastAttemptAt: now,
    };
  }

  // Decay completely after quiet period past any cooldown
  if (
    now >= existing.blockedUntil &&
    now - existing.lastAttemptAt > policy.decayMs
  ) {
    return {
      attempts: 0,
      windowStart: now,
      violations: 0,
      blockedUntil: 0,
      lastAttemptAt: now,
    };
  }

  // Reset attempt counter if sliding window rolled over and not currently blocked
  if (
    now >= existing.blockedUntil &&
    now - existing.windowStart > policy.windowMs &&
    existing.violations === 0
  ) {
    return {
      attempts: 0,
      windowStart: now,
      violations: 0,
      blockedUntil: 0,
      lastAttemptAt: now,
    };
  }

  return existing;
}

/**
 * Checks whether an auth request is currently in an exponential backoff cooldown
 * for either the client IP or the target account.
 *
 * When `consumeAttempt` is true (e.g. magic link / OAuth / challenge issuance),
 * exceeding the threshold triggers an exponentially growing cooldown instead of
 * a permanent hard lockout, allowing a retry once the cooldown expires.
 */
export function checkAuthBackoff(
  req: Request,
  policy: AuthBackoffPolicy,
  accountIdentifier?: string | null,
  options: { consumeAttempt?: boolean } = {},
): RateLimitResult {
  const now = Date.now();
  const store = getStore();
  const ip = getClientIp(req);
  const consumeAttempt = options.consumeAttempt ?? true;

  const targets: Array<{ key: string; maxAttempts: number }> = [
    { key: `${policy.prefix}:ip:${ip}`, maxAttempts: policy.ipMaxAttempts },
  ];

  if (accountIdentifier) {
    targets.push({
      key: `${policy.prefix}:acct:${hashRateLimitKey(accountIdentifier)}`,
      maxAttempts: policy.accountMaxAttempts,
    });
  }

  // First check if any target is currently in an active backoff window
  let maxBlockedUntil = 0;
  let minRemaining = Infinity;
  let effectiveLimit = policy.ipMaxAttempts;
  let earliestReset = now + policy.windowMs;

  for (const target of targets) {
    const entry = getOrResetBackoffEntry(store, target.key, policy, now);
    if (now < entry.blockedUntil) {
      if (entry.blockedUntil > maxBlockedUntil) {
        maxBlockedUntil = entry.blockedUntil;
      }
      effectiveLimit = Math.min(effectiveLimit, target.maxAttempts);
    }
    const rem = Math.max(0, target.maxAttempts - entry.attempts);
    if (rem < minRemaining) {
      minRemaining = rem;
      effectiveLimit = target.maxAttempts;
    }
    earliestReset = Math.min(earliestReset, entry.windowStart + policy.windowMs);
  }

  if (maxBlockedUntil > now) {
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((maxBlockedUntil - now) / 1000),
    );
    return {
      allowed: false,
      limit: effectiveLimit,
      remaining: 0,
      resetAt: maxBlockedUntil,
      retryAfterSeconds,
      headers: buildHeaders(
        effectiveLimit,
        0,
        maxBlockedUntil,
        retryAfterSeconds,
      ),
    };
  }

  if (!consumeAttempt) {
    return {
      allowed: true,
      limit: effectiveLimit,
      remaining: minRemaining === Infinity ? effectiveLimit : minRemaining,
      resetAt: earliestReset,
      retryAfterSeconds: 0,
      headers: buildHeaders(
        effectiveLimit,
        minRemaining === Infinity ? effectiveLimit : minRemaining,
        earliestReset,
      ),
    };
  }

  // Consume an attempt on all target buckets
  let rejectedUntil = 0;
  let minRemAfter = Infinity;

  for (const target of targets) {
    const entry = getOrResetBackoffEntry(store, target.key, policy, now);
    entry.lastAttemptAt = now;

    if (entry.violations > 0) {
      // Cooldown just elapsed: allow this single retry, but arm next exponential backoff
      const nextBackoff = Math.min(
        policy.maxBackoffMs,
        policy.baseBackoffMs * 2 ** entry.violations,
      );
      entry.violations += 1;
      entry.blockedUntil = now + nextBackoff;
      entry.attempts += 1;
      store.backoffs.set(target.key, entry);
      minRemAfter = 0;
      continue;
    }

    entry.attempts += 1;
    if (entry.attempts > target.maxAttempts) {
      entry.violations = 1;
      const backoffMs = Math.min(policy.maxBackoffMs, policy.baseBackoffMs);
      entry.blockedUntil = now + backoffMs;
      rejectedUntil = Math.max(rejectedUntil, entry.blockedUntil);
      minRemAfter = 0;
    } else {
      minRemAfter = Math.min(
        minRemAfter,
        Math.max(0, target.maxAttempts - entry.attempts),
      );
    }

    store.backoffs.set(target.key, entry);
  }

  if (rejectedUntil > now) {
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((rejectedUntil - now) / 1000),
    );
    return {
      allowed: false,
      limit: effectiveLimit,
      remaining: 0,
      resetAt: rejectedUntil,
      retryAfterSeconds,
      headers: buildHeaders(effectiveLimit, 0, rejectedUntil, retryAfterSeconds),
    };
  }

  return {
    allowed: true,
    limit: effectiveLimit,
    remaining: minRemAfter === Infinity ? 0 : minRemAfter,
    resetAt: earliestReset,
    retryAfterSeconds: 0,
    headers: buildHeaders(
      effectiveLimit,
      minRemAfter === Infinity ? 0 : minRemAfter,
      earliestReset,
    ),
  };
}

/**
 * Records a failed authentication verification (e.g., invalid passkey assertion)
 * and applies exponential backoff once free attempts are exceeded.
 */
export function recordAuthFailure(
  req: Request,
  policy: AuthBackoffPolicy,
  accountIdentifier?: string | null,
): { retryAfterSeconds: number } {
  const now = Date.now();
  const store = getStore();
  const ip = getClientIp(req);

  const targets: Array<{ key: string; maxAttempts: number }> = [
    { key: `${policy.prefix}:ip:${ip}`, maxAttempts: policy.ipMaxAttempts },
  ];

  if (accountIdentifier) {
    targets.push({
      key: `${policy.prefix}:acct:${hashRateLimitKey(accountIdentifier)}`,
      maxAttempts: policy.accountMaxAttempts,
    });
  }

  let maxBlockedUntil = 0;

  for (const target of targets) {
    const entry = getOrResetBackoffEntry(store, target.key, policy, now);
    entry.lastAttemptAt = now;
    entry.attempts += 1;

    if (entry.attempts > target.maxAttempts) {
      entry.violations += 1;
      const backoffMs = Math.min(
        policy.maxBackoffMs,
        policy.baseBackoffMs * 2 ** (entry.violations - 1),
      );
      entry.blockedUntil = now + backoffMs;
      maxBlockedUntil = Math.max(maxBlockedUntil, entry.blockedUntil);
    }

    store.backoffs.set(target.key, entry);
  }

  return {
    retryAfterSeconds:
      maxBlockedUntil > now
        ? Math.max(1, Math.ceil((maxBlockedUntil - now) / 1000))
        : 0,
  };
}

/**
 * Resets exponential backoff state upon successful authentication.
 */
export function resetAuthBackoff(
  req: Request,
  policy: AuthBackoffPolicy,
  accountIdentifier?: string | null,
): void {
  const store = getStore();
  const ip = getClientIp(req);
  store.backoffs.delete(`${policy.prefix}:ip:${ip}`);
  if (accountIdentifier) {
    store.backoffs.delete(
      `${policy.prefix}:acct:${hashRateLimitKey(accountIdentifier)}`,
    );
  }
}

export function rateLimitExceededResponse(
  result: RateLimitResult,
  message = "Too many requests. Please try again later.",
): NextResponse {
  return NextResponse.json(
    {
      error: message,
      retryAfter: result.retryAfterSeconds,
    },
    {
      status: 429,
      headers: result.headers,
    },
  );
}

// ───────── ENDPOINT POLICIES ─────────

export const RATE_LIMIT_POLICIES = {
  // Authentication: Email magic link & OAuth initiation / callbacks (per-IP + per-account with exponential backoff)
  authEmailSignIn: {
    prefix: "auth-email-signin",
    ipMaxAttempts: 10,
    accountMaxAttempts: 3,
    windowMs: 10 * 60 * 1000, // 10 minutes
    baseBackoffMs: 15 * 1000, // 15s -> 30s -> 60s -> ...
    maxBackoffMs: 15 * 60 * 1000, // capped at 15 minutes (no hard lockout)
    decayMs: 30 * 60 * 1000,
  } satisfies AuthBackoffPolicy,

  authOAuth: {
    prefix: "auth-oauth",
    ipMaxAttempts: 15,
    accountMaxAttempts: 8,
    windowMs: 10 * 60 * 1000,
    baseBackoffMs: 10 * 1000,
    maxBackoffMs: 15 * 60 * 1000,
    decayMs: 30 * 60 * 1000,
  } satisfies AuthBackoffPolicy,

  authVerify: {
    prefix: "passkey-verify",
    ipMaxAttempts: 10,
    accountMaxAttempts: 5,
    windowMs: 10 * 60 * 1000,
    baseBackoffMs: 5 * 1000, // 5s -> 10s -> 20s -> 40s -> ...
    maxBackoffMs: 15 * 60 * 1000, // capped at 15 minutes (no hard lockout)
    decayMs: 30 * 60 * 1000,
  } satisfies AuthBackoffPolicy,

  authChallenge: {
    prefix: "passkey-challenge",
    ipMaxAttempts: 20,
    accountMaxAttempts: 10,
    windowMs: 5 * 60 * 1000,
    baseBackoffMs: 5 * 1000,
    maxBackoffMs: 10 * 60 * 1000,
    decayMs: 20 * 60 * 1000,
  } satisfies AuthBackoffPolicy,

  // Read endpoints (NextAuth session/csrf/providers, user data GET)
  authRead: {
    prefix: "auth-read",
    ipLimit: 120,
    windowMs: 60 * 1000,
  } satisfies SlidingWindowPolicy,

  dataRead: {
    prefix: "data-read",
    ipLimit: 120,
    accountLimit: 90,
    windowMs: 60 * 1000,
  } satisfies SlidingWindowPolicy,

  // Write / mutation endpoints
  dataWrite: {
    prefix: "data-write",
    ipLimit: 60,
    accountLimit: 40,
    windowMs: 60 * 1000,
  } satisfies SlidingWindowPolicy,

  // Destructive account/data deletion
  destructiveWrite: {
    prefix: "destructive-write",
    ipLimit: 10,
    accountLimit: 5,
    windowMs: 15 * 60 * 1000,
  } satisfies SlidingWindowPolicy,

  // AI chat / embedding endpoints
  aiChat: {
    prefix: "ai-chat",
    ipLimit: 20,
    accountLimit: 10,
    windowMs: 60 * 1000,
  } satisfies SlidingWindowPolicy,

  // Email sending / cron triggers
  emailSend: {
    prefix: "email-send",
    ipLimit: 5,
    accountLimit: 3,
    windowMs: 15 * 60 * 1000,
  } satisfies SlidingWindowPolicy,

  cron: {
    prefix: "cron-trigger",
    ipLimit: 6,
    windowMs: 15 * 60 * 1000,
  } satisfies SlidingWindowPolicy,
};
