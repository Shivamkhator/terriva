"use client";

import { ReactNode, useEffect, useSyncExternalStore } from "react";
import { getLockState, setLockState } from "@/lib/passkeyLock";
import {
  getCachedPasskeyInfo,
  setCachedPasskeyInfo,
} from "@/lib/clientCache";
import { UnlockScreen } from "@/components/UnlockScreen";

type PasskeyGuardProps = {
  children: ReactNode;
  userId?: string;
  initialUnlocked?: boolean;
  initialHasPasskeys?: boolean;
  initialPasskeyCount?: number;
};

const subscribe = (callback: () => void) => {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("storage", callback);
  window.addEventListener("terriva-lock-change", callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener("terriva-lock-change", callback);
  };
};

export function PasskeyGuard({
  children,
  userId,
  initialUnlocked = false,
  initialHasPasskeys,
  initialPasskeyCount,
}: PasskeyGuardProps) {
  const isDev =
    process.env.NODE_ENV === "development" &&
    process.env.NEXT_PUBLIC_ENABLE_PASSKEY_IN_DEV !== "true";

  useEffect(() => {
    if (!userId) return;

    if (initialUnlocked && !isDev) {
      const existing = getLockState(userId);
      if (!existing?.isUnlocked) {
        setLockState({
          isUnlocked: true,
          unlockedAt: Date.now(),
          userId,
        });
      }
    }

    if (typeof initialPasskeyCount === "number") {
      setCachedPasskeyInfo(userId, {
        hasPasskeys: initialPasskeyCount > 0,
        count: initialPasskeyCount,
      });
    } else if (typeof initialHasPasskeys === "boolean") {
      const existing = getCachedPasskeyInfo(userId);
      setCachedPasskeyInfo(userId, {
        hasPasskeys: initialHasPasskeys,
        count: existing?.count ?? (initialHasPasskeys ? 1 : 0),
      });
    }
  }, [initialHasPasskeys, initialPasskeyCount, initialUnlocked, isDev, userId]);

  const clientUnlocked = useSyncExternalStore(
    subscribe,
    () => {
      if (isDev || initialUnlocked) return true;
      return Boolean(getLockState(userId)?.isUnlocked);
    },
    () => isDev || initialUnlocked,
  );

  if (!clientUnlocked) {
    return (
      <UnlockScreen
        userId={userId}
        initialHasPasskeys={initialHasPasskeys}
        onUnlock={() => {
          if (typeof window !== "undefined") {
            window.dispatchEvent(new Event("terriva-lock-change"));
          }
        }}
      />
    );
  }

  return <>{children}</>;
}
