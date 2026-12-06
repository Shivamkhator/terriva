import { clearAllClientCaches } from "@/lib/clientCache";

export interface LockState {
  isUnlocked: boolean;
  unlockedAt: number;
  expiresAt?: number;
  userId?: string; // Track which user unlocked
}

const LOCK_DURATION = 4 * 60 * 60 * 1000; // 4 hours (matches server passkey cookie)
const STORAGE_KEY = "passkey_lock_state";

export function getLockState(expectedUserId?: string): LockState | null {
  if (typeof window === "undefined") return null;

  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) return null;

    const state: LockState = JSON.parse(stored);
    const expiresAt = state.expiresAt ?? state.unlockedAt + LOCK_DURATION;

    if (!state.isUnlocked || Date.now() > expiresAt) {
      localStorage.removeItem(STORAGE_KEY);
      return null;
    }

    if (expectedUserId && state.userId && state.userId !== expectedUserId) {
      localStorage.removeItem(STORAGE_KEY);
      return null;
    }

    return state;
  } catch {
    return null;
  }
}

export function setLockState(state: LockState) {
  if (typeof window === "undefined") return;

  try {
    const now = state.unlockedAt || Date.now();
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        ...state,
        unlockedAt: now,
        expiresAt: state.expiresAt ?? now + LOCK_DURATION,
      }),
    );
  } catch {
    // Ignore storage quota/availability errors
  }
}

export function clearLockState(
  options: { clearCaches?: boolean; skipFetch?: boolean } = {},
) {
  if (typeof window === "undefined") return;

  try {
    localStorage.removeItem(STORAGE_KEY);
    if (options.clearCaches) {
      clearAllClientCaches();
    }
    if (!options.skipFetch) {
      fetch("/api/passkey/lock", { method: "POST", keepalive: true }).catch(
        () => {},
      );
    }
  } catch {
    // Ignore storage availability errors
  }
}

export function isUnlocked(userId: string): boolean {
  const state = getLockState(userId);
  return Boolean(state?.isUnlocked);
}
