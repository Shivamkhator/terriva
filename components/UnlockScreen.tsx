"use client";
import { useState, useEffect, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import {
  startRegistration,
  startAuthentication,
} from "@simplewebauthn/browser";
import type { PublicKeyCredentialRequestOptionsJSON } from "@simplewebauthn/browser";
import { getLockState, setLockState } from "@/lib/passkeyLock";
import { triggerFeedback } from "@/lib/feedback";
import {
  fetchAllUserDataInParallel,
  getCachedAuthState,
  getCachedPasskeyInfo,
  redirectToLoginOnExpiredSession,
  setCachedPasskeyInfo,
} from "@/lib/clientCache";

interface UnlockScreenProps {
  userId?: string;
  initialHasPasskeys?: boolean;
  onUnlock?: () => void;
}

export function UnlockScreen({
  userId,
  initialHasPasskeys,
  onUnlock,
}: UnlockScreenProps) {
  const router = useRouter();
  const { data: session } = useSession();
  const effectiveUserId =
    userId ?? session?.user?.id ?? getCachedAuthState()?.userId;

  const resolvedInitialHasPasskeys =
    typeof initialHasPasskeys === "boolean" ? initialHasPasskeys : null;

  const [isVerifying, setIsVerifying] = useState(false);
  const [hasPasskeys, setHasPasskeys] = useState<boolean | null>(
    resolvedInitialHasPasskeys,
  );
  const [isLoading, setIsLoading] = useState(
    resolvedInitialHasPasskeys === null,
  );
  const [statusError, setStatusError] = useState<string | null>(null);
  const autoVerifyAttempted = useRef(false);

  const completeUnlock = useCallback(
    (targetUserId?: string) => {
      triggerFeedback("success");
      setLockState({
        isUnlocked: true,
        unlockedAt: Date.now(),
        userId: targetUserId,
      });
      if (targetUserId) {
        // Warm cycle data cache in parallel so dashboard/insights open instantly
        void fetchAllUserDataInParallel(targetUserId, {
          includePeriods: true,
          includeFlows: true,
          includeInsights: true,
          includePreferences: true,
        });
      }
      if (onUnlock) {
        onUnlock();
      } else {
        router.refresh();
      }
    },
    [onUnlock, router],
  );

  const runPasskeyAuthentication = useCallback(
    async (prefetchedOptions?: PublicKeyCredentialRequestOptionsJSON | null) => {
      setIsVerifying(true);
      setStatusError(null);
      try {
        let options = prefetchedOptions ?? null;

        if (!options?.challenge) {
          const res = await fetch("/api/passkey/auth/options", {
            method: "POST",
          });
          if (res.status === 401) {
            redirectToLoginOnExpiredSession(router);
            return;
          }
          const data = await res.json().catch(() => null);
          if (!res.ok || !data?.challenge) {
            setStatusError(
              res.status === 429
                ? "Too many verification attempts. Please wait a moment and try again."
                : "Unable to start passkey verification. Please try again.",
            );
            setIsVerifying(false);
            return;
          }
          options = data as PublicKeyCredentialRequestOptionsJSON;
        }

        const assertion = await startAuthentication({ optionsJSON: options });

        const verifyRes = await fetch("/api/passkey/auth/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(assertion),
        });

        if (verifyRes.status === 401) {
          redirectToLoginOnExpiredSession(router);
          return;
        }

        if (verifyRes.ok) {
          completeUnlock(effectiveUserId);
        } else {
          setStatusError(
            verifyRes.status === 429
              ? "Too many failed attempts. Please wait a moment and try again."
              : "Passkey verification failed. Please try again.",
          );
          setIsVerifying(false);
        }
      } catch {
        setStatusError("Passkey verification was cancelled or failed.");
        setIsVerifying(false);
      }
    },
    [completeUnlock, effectiveUserId, router],
  );

  useEffect(() => {
    const lock = getLockState(effectiveUserId);
    if (lock?.isUnlocked) {
      if (onUnlock) {
        onUnlock();
      } else {
        router.refresh();
      }
    }
  }, [effectiveUserId, onUnlock, router]);

  useEffect(() => {
    let active = true;

    async function initPasskeyCheck() {
      const lock = getLockState(effectiveUserId);
      if (lock?.isUnlocked) {
        if (active) setIsLoading(false);
        return;
      }

      // Use SSR prop or 10-minute browser storage cache without calling /api/passkey/check
      const knownHasPasskeys =
        resolvedInitialHasPasskeys ??
        getCachedPasskeyInfo(effectiveUserId)?.hasPasskeys ??
        null;

      if (knownHasPasskeys !== null) {
        if (effectiveUserId) {
          const existing = getCachedPasskeyInfo(effectiveUserId);
          setCachedPasskeyInfo(effectiveUserId, {
            hasPasskeys: knownHasPasskeys,
            count: existing?.count ?? (knownHasPasskeys ? 1 : 0),
          });
        }
        if (active) {
          setHasPasskeys(knownHasPasskeys);
          setIsLoading(false);
        }
        if (knownHasPasskeys && !autoVerifyAttempted.current) {
          autoVerifyAttempted.current = true;
          await runPasskeyAuthentication();
        }
        return;
      }

      // Cold cache: fetch /api/passkey/check and /api/passkey/auth/options in parallel
      try {
        const [checkRes, optionsRes] = await Promise.all([
          fetch("/api/passkey/check"),
          fetch("/api/passkey/auth/options", { method: "POST" }),
        ]);

        const checkData = await checkRes.json().catch(() => null);
        const optionsData = optionsRes.ok
          ? await optionsRes.json().catch(() => null)
          : null;

        if (!active) return;

        if (checkRes.status === 401) {
          router.replace("/login");
          return;
        }

        if (!checkRes.ok || !checkData) {
          setStatusError("Unable to verify passkey status. Please refresh and try again.");
          setIsLoading(false);
          return;
        }

        const userHasPasskeys = Boolean(checkData.hasPasskeys);
        const count =
          typeof checkData.count === "number"
            ? checkData.count
            : userHasPasskeys
              ? 1
              : 0;

        if (effectiveUserId) {
          setCachedPasskeyInfo(effectiveUserId, {
            hasPasskeys: userHasPasskeys,
            count,
          });
        }

        setHasPasskeys(userHasPasskeys);
        setIsLoading(false);

        if (userHasPasskeys && !autoVerifyAttempted.current) {
          autoVerifyAttempted.current = true;
          await runPasskeyAuthentication(
            optionsData?.challenge
              ? (optionsData as PublicKeyCredentialRequestOptionsJSON)
              : null,
          );
        }
      } catch {
        if (active) {
          setStatusError("Unable to verify passkey status. Please refresh and try again.");
          setIsLoading(false);
        }
      }
    }

    void initPasskeyCheck();
    return () => {
      active = false;
    };
  }, [
    effectiveUserId,
    resolvedInitialHasPasskeys,
    router,
    runPasskeyAuthentication,
  ]);

  async function handleCreate() {
    setIsVerifying(true);
    setStatusError(null);
    try {
      const res = await fetch("/api/passkey/register/options", {
        method: "POST",
      });

      const options = await res.json().catch(() => null);

      if (res.status === 401) {
        redirectToLoginOnExpiredSession(router);
        return;
      }

      if (!res.ok || !options?.challenge) {
        setStatusError(
          res.status === 429
            ? "Too many attempts. Please wait a moment and try again."
            : "Unable to start passkey registration. Please try again.",
        );
        setIsVerifying(false);
        return;
      }

      const attestation = await startRegistration({ optionsJSON: options });

      const verifyRes = await fetch("/api/passkey/register/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(attestation),
      });

      if (verifyRes.status === 401) {
        redirectToLoginOnExpiredSession(router);
        return;
      }

      if (verifyRes.ok) {
        if (effectiveUserId) {
          const prevCount = getCachedPasskeyInfo(effectiveUserId)?.count ?? 0;
          setCachedPasskeyInfo(effectiveUserId, {
            hasPasskeys: true,
            count: prevCount + 1,
          });
        }
        setHasPasskeys(true);
        completeUnlock(effectiveUserId);
      } else {
        setStatusError(
          verifyRes.status === 429
            ? "Too many attempts. Please wait a moment and try again."
            : "Passkey registration failed. Please try again.",
        );
        setIsVerifying(false);
      }
    } catch {
      setStatusError("Passkey registration was cancelled or failed.");
      setIsVerifying(false);
    }
  }

  if (isLoading) {
    return (
      <div className="flex h-screen items-center justify-center">
        <div className="text-center">
          <video
            src="/Loader.webm"
            className="mx-auto w-16 h-16"
            autoPlay
            loop
            muted
          />
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen items-center justify-center">
      <div className="text-center space-y-2">
        <h2 className="text-xl font-semibold">
          {hasPasskeys === null
            ? "Passkey Lock"
            : hasPasskeys
              ? "Unlock with Passkey"
              : "Create Passkey"}
        </h2>
        <p className="text-sm text-gray-500">
          {hasPasskeys === null
            ? "Check your connection and retry"
            : hasPasskeys
              ? "Verify with your device to continue"
              : "Create a passkey to secure your account"}
        </p>
        {statusError && (
          <p className="text-xs text-red-600 max-w-xs mx-auto pt-1">
            {statusError}
          </p>
        )}
        <div className="flex flex-col">
          <button
            onClick={() => {
              if (hasPasskeys === null) {
                router.refresh();
                return;
              }
              if (hasPasskeys) {
                void runPasskeyAuthentication();
              } else {
                void handleCreate();
              }
            }}
            disabled={isVerifying}
            className="px-4 py-2 mt-6 rounded-lg bg-primary text-white text-lg hover:transform hover:scale-105 disabled:opacity-50"
          >
            {isVerifying
              ? "Verifying..."
              : hasPasskeys === null
                ? "Retry"
                : hasPasskeys
                  ? "Verify Passkey"
                  : "Create Passkey"}
          </button>

          {hasPasskeys && !isVerifying && (
            <button
              onClick={() => void handleCreate()}
              className="px-4 py-2 mt-2 rounded-lg bg-accent text-white text-lg hover:transform hover:scale-105"
            >
              Add New Passkey
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
