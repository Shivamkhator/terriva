import type {
  SerializedCycleInsight,
  SerializedFlow,
  SerializedPeriod,
  UserPreferences,
} from "@/lib/userData";

export const CLIENT_CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes

const AUTH_CACHE_KEY = "terriva_auth_cache";
const PASSKEY_INFO_KEY = "terriva_passkey_info";
const DATA_CACHE_PREFIX = "terriva_cycle_data_";

export interface CachedAuthState {
  userId: string;
  email?: string | null;
  name?: string | null;
  cachedAt: number;
  expiresAt: number;
}

export interface CachedPasskeyInfo {
  userId: string;
  hasPasskeys: boolean;
  count: number;
  cachedAt: number;
  expiresAt: number;
}

export interface CachedCycleData {
  userId: string;
  periods?: SerializedPeriod[];
  flows?: SerializedFlow[];
  insights?: SerializedCycleInsight;
  preferences?: UserPreferences;
  cachedAt: number;
  expiresAt: number;
}

function readJson<T extends { expiresAt: number }>(key: string): T | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as T;
    if (
      !parsed ||
      typeof parsed.expiresAt !== "number" ||
      Date.now() > parsed.expiresAt
    ) {
      localStorage.removeItem(key);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function writeJson<T>(key: string, value: T): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

function removeKey(key: string): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(key);
  } catch {
    // Ignore storage errors
  }
}

// ───────── AUTH / LOGIN CACHE (10 min TTL) ─────────

export function getCachedAuthState(): CachedAuthState | null {
  return readJson<CachedAuthState>(AUTH_CACHE_KEY);
}

export function setCachedAuthState(user: {
  id: string;
  email?: string | null;
  name?: string | null;
}): void {
  if (!user.id) return;
  const now = Date.now();
  writeJson<CachedAuthState>(AUTH_CACHE_KEY, {
    userId: user.id,
    email: user.email ?? null,
    name: user.name ?? null,
    cachedAt: now,
    expiresAt: now + CLIENT_CACHE_TTL_MS,
  });
}

export function clearCachedAuthState(): void {
  removeKey(AUTH_CACHE_KEY);
}

// ───────── PASSKEY INFO CACHE (10 min TTL) ─────────

export function getCachedPasskeyInfo(
  userId?: string,
): CachedPasskeyInfo | null {
  const cached = readJson<CachedPasskeyInfo>(PASSKEY_INFO_KEY);
  if (!cached) return null;
  if (userId && cached.userId !== userId) {
    removeKey(PASSKEY_INFO_KEY);
    return null;
  }
  return cached;
}

export function setCachedPasskeyInfo(
  userId: string,
  info: { hasPasskeys: boolean; count: number },
): void {
  if (!userId) return;
  const now = Date.now();
  writeJson<CachedPasskeyInfo>(PASSKEY_INFO_KEY, {
    userId,
    hasPasskeys: info.hasPasskeys,
    count: info.count,
    cachedAt: now,
    expiresAt: now + CLIENT_CACHE_TTL_MS,
  });
}

export function clearCachedPasskeyInfo(): void {
  removeKey(PASSKEY_INFO_KEY);
}

// ───────── USER CYCLE DATA CACHE (10 min TTL) ─────────

export function getCachedCycleData(userId?: string): CachedCycleData | null {
  if (!userId) return null;
  const cached = readJson<CachedCycleData>(`${DATA_CACHE_PREFIX}${userId}`);
  if (!cached || cached.userId !== userId) return null;
  return cached;
}

export function setCachedCycleData(
  userId: string,
  partial: Partial<Omit<CachedCycleData, "userId" | "cachedAt" | "expiresAt">>,
): void {
  if (!userId) return;
  const existing = getCachedCycleData(userId);
  const now = Date.now();
  writeJson<CachedCycleData>(`${DATA_CACHE_PREFIX}${userId}`, {
    ...(existing ?? {}),
    ...partial,
    userId,
    cachedAt: now,
    expiresAt: now + CLIENT_CACHE_TTL_MS,
  });
}

export function clearCachedCycleData(userId?: string): void {
  if (typeof window === "undefined") return;
  if (userId) {
    removeKey(`${DATA_CACHE_PREFIX}${userId}`);
    return;
  }
  try {
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const key = localStorage.key(i);
      if (key?.startsWith(DATA_CACHE_PREFIX)) {
        localStorage.removeItem(key);
      }
    }
  } catch {
    // Ignore storage errors
  }
}

export function clearAllClientCaches(): void {
  clearCachedAuthState();
  clearCachedPasskeyInfo();
  clearCachedCycleData();
}

/**
 * Fetches missing user data in parallel and populates the 10-minute browser cache.
 */
export async function fetchAllUserDataInParallel(
  userId: string,
  options: {
    includePeriods?: boolean;
    includeFlows?: boolean;
    includeInsights?: boolean;
    includePreferences?: boolean;
    includePasskeyCheck?: boolean;
  } = {},
): Promise<{
  periods?: SerializedPeriod[];
  flows?: SerializedFlow[];
  insights?: SerializedCycleInsight;
  preferences?: UserPreferences;
  passkeyInfo?: { hasPasskeys: boolean; count: number };
}> {
  const {
    includePeriods = true,
    includeFlows = true,
    includeInsights = true,
    includePreferences = false,
    includePasskeyCheck = false,
  } = options;

  const [periodsRes, flowsRes, insightsRes, prefsRes, passkeyRes] =
    await Promise.all([
      includePeriods
        ? fetch("/api/periods").catch(() => null)
        : Promise.resolve(null),
      includeFlows
        ? fetch("/api/flows").catch(() => null)
        : Promise.resolve(null),
      includeInsights
        ? fetch("/api/insights").catch(() => null)
        : Promise.resolve(null),
      includePreferences
        ? fetch("/api/user/me").catch(() => null)
        : Promise.resolve(null),
      includePasskeyCheck
        ? fetch("/api/passkey/check").catch(() => null)
        : Promise.resolve(null),
    ]);

  const result: {
    periods?: SerializedPeriod[];
    flows?: SerializedFlow[];
    insights?: SerializedCycleInsight;
    preferences?: UserPreferences;
    passkeyInfo?: { hasPasskeys: boolean; count: number };
  } = {};

  const [periods, flows, insights, preferences, passkeyInfo] = await Promise.all([
    periodsRes?.ok ? (periodsRes.json().catch(() => undefined) as Promise<SerializedPeriod[] | undefined>) : Promise.resolve(undefined),
    flowsRes?.ok ? (flowsRes.json().catch(() => undefined) as Promise<SerializedFlow[] | undefined>) : Promise.resolve(undefined),
    insightsRes?.ok ? (insightsRes.json().catch(() => undefined) as Promise<SerializedCycleInsight | undefined>) : Promise.resolve(undefined),
    prefsRes?.ok ? (prefsRes.json().catch(() => undefined) as Promise<UserPreferences | undefined>) : Promise.resolve(undefined),
    passkeyRes?.ok
      ? (passkeyRes.json().catch(() => undefined) as Promise<
          { hasPasskeys: boolean; count: number } | undefined
        >)
      : Promise.resolve(undefined),
  ]);

  if (periods !== undefined) result.periods = periods;
  if (flows !== undefined) result.flows = flows;
  if (insights !== undefined) result.insights = insights;
  if (preferences !== undefined) result.preferences = preferences;
  if (passkeyInfo !== undefined) {
    result.passkeyInfo = passkeyInfo;
    setCachedPasskeyInfo(userId, passkeyInfo);
  }

  if (
    periods !== undefined ||
    flows !== undefined ||
    insights !== undefined ||
    preferences !== undefined
  ) {
    setCachedCycleData(userId, {
      ...(periods !== undefined ? { periods } : {}),
      ...(flows !== undefined ? { flows } : {}),
      ...(insights !== undefined ? { insights } : {}),
      ...(preferences !== undefined ? { preferences } : {}),
    });
  }

  return result;
}
