"use client";
import { useState, useEffect, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import {
  startRegistration,
  startAuthentication,
} from "@simplewebauthn/browser";
import { getLockState, setLockState } from "@/lib/passkeyLock";

interface UnlockScreenProps {
  onUnlock?: () => void;
}

export function UnlockScreen({ onUnlock }: UnlockScreenProps) {
  const [isVerifying, setIsVerifying] = useState(false);
  const [hasPasskeys, setHasPasskeys] = useState<boolean | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const router = useRouter();
  const { data: session } = useSession();
  const autoVerifyAttempted = useRef(false);

  const handleVerify = useCallback(async () => {
    setIsVerifying(true);
    try {
      const res = await fetch("/api/passkey/auth/options", {
        method: "POST",
      });

      const options = await res.json();

      if (!options?.challenge) {
        setIsVerifying(false);
        return;
      }

      const assertion = await startAuthentication({ optionsJSON: options });

      const verifyRes = await fetch("/api/passkey/auth/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(assertion),
      });

      if (verifyRes.ok) {
        setLockState({
          isUnlocked: true,
          unlockedAt: Date.now(),
          userId: session?.user?.id,
        });
        if (onUnlock) {
          onUnlock();
        } else {
          router.refresh();
        }
      } else {
        await verifyRes.text();
        setIsVerifying(false);
      }
    } catch (error) {
      console.error("Passkey verification error:", error);
      setIsVerifying(false);
    }
  }, [onUnlock, router, session?.user?.id]);

  useEffect(() => {
    const lock = getLockState();

    if (lock?.isUnlocked) {
      if (onUnlock) {
        onUnlock();
      } else {
        router.refresh();
      }
    }
  }, [onUnlock, router]);

  useEffect(() => {
    let active = true;

    async function checkPasskeys() {
      try {
        const res = await fetch("/api/passkey/check");
        const data = await res.json();
        if (!active) return;
        setHasPasskeys(data.hasPasskeys);
        const lock = getLockState();

        if (
          data.hasPasskeys &&
          !lock?.isUnlocked &&
          !autoVerifyAttempted.current
        ) {
          autoVerifyAttempted.current = true;
          await handleVerify();
        }
      } catch (error) {
        console.error("Failed to check passkeys:", error);
        if (active) setHasPasskeys(false);
      } finally {
        if (active) setIsLoading(false);
      }
    }

    void checkPasskeys();
    return () => {
      active = false;
    };
  }, [handleVerify]);

  async function handleCreate() {
    setIsVerifying(true);
    try {
      const res = await fetch("/api/passkey/register/options", {
        method: "POST",
      });

      const options = await res.json();

      if (!options?.challenge) {
        setIsVerifying(false);
        return;
      }

      const attestation = await startRegistration({ optionsJSON: options });

      const verifyRes = await fetch("/api/passkey/register/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(attestation),
      });

      if (verifyRes.ok) {
        setLockState({
          isUnlocked: true,
          unlockedAt: Date.now(),
          userId: session?.user?.id,
        });
        if (onUnlock) {
          onUnlock();
        } else {
          router.refresh();
        }
      } else {
        await verifyRes.text();
        setIsVerifying(false);
      }
    } catch (error) {
      console.error("Passkey creation error:", error);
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
          {hasPasskeys ? "Unlock with Passkey" : "Create Passkey"}
        </h2>
        <p className="text-sm text-gray-500">
          {hasPasskeys
            ? "Verify with your device to continue"
            : "Create a passkey to secure your account"}
        </p>
        <div className="flex flex-col">
          <button
            onClick={hasPasskeys ? handleVerify : handleCreate}
            disabled={isVerifying}
            className="px-4 py-2 mt-6 rounded-lg bg-primary text-white text-lg hover:transform hover:scale-105 disabled:opacity-50"
          >
            {isVerifying
              ? "Verifying..."
              : hasPasskeys
                ? "Verify Passkey"
                : "Create Passkey"}
          </button>

          {hasPasskeys && !isVerifying && (
            <button
              onClick={handleCreate}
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
