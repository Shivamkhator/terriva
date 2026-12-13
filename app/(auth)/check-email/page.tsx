"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { signIn, useSession } from "next-auth/react";
import { toast } from "sonner";
import AuthShell, {
  authHoverHandlers,
  emptyAuthSubscribe,
} from "@/components/AuthShell";

const getStoredEmail = () =>
  typeof window !== "undefined" ? sessionStorage.getItem("tmail") ?? "" : "";

export default function CheckEmailPage() {
  const email = useSyncExternalStore(
    emptyAuthSubscribe,
    getStoredEmail,
    () => "",
  );
  const callbackUrl = "/";
  const { data: session } = useSession();

  const [cooldown, setCooldown] = useState<number>(0);
  useEffect(() => {
    let t: NodeJS.Timeout | null = null;
    if (cooldown > 0) {
      t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    }
    return () => {
      if (t) clearTimeout(t);
    };
  }, [cooldown]);

  useEffect(() => {
    if (session?.user?.email) {
      sessionStorage.removeItem("tmail");
    }
  }, [session]);

  const handleResend = async () => {
    if (!email || cooldown > 0) return;
    setCooldown(30);
    try {
      const res = await signIn("email", { email, callbackUrl, redirect: false });
      if (!res || !res.ok || res.error) {
        if (res?.status === 429 || res?.error === "TooManyRequests") {
          toast.error(
            "Too many attempts. Please wait a moment before resending.",
          );
        } else {
          toast.error("Unable to resend login link. Please try again.");
        }
      } else {
        toast.success("Login link sent");
      }
    } catch {
      toast.error("Unable to resend login link. Please try again.");
    }
  };

  return (
    <AuthShell>
      <div className="space-y-3 mt-6 justify-center text-center">
        <h2 className="text-3xl font-semibold text-gray-800 mb-3">
          Check your inbox
        </h2>

        <p className="text-sm text-gray-500 max-w-xs mx-auto">
          A sign in link has been sent to your email address. Click the link in
          the message to complete login.
        </p>

        <button
          onClick={handleResend}
          disabled={cooldown > 0 || !email}
          className="relative w-full rounded-xl py-3 font-medium text-white transition-all duration-200 hover:-translate-x-0.5 hover:-translate-y-0.5 disabled:opacity-70 bg-action hover:bg-teal-700"
          style={{
            border: "0.5px solid #2a2a2a",
            boxShadow: "2px 2px 1px rgb(0, 0, 0)",
          }}
          onMouseEnter={authHoverHandlers.primaryEnter}
          onMouseLeave={authHoverHandlers.primaryLeave}
        >
          {cooldown > 0 ? `Resend in ${cooldown}s` : "Resend Login Link"}
        </button>
      </div>

      <div className="space-y-4">
        <button
          type="button"
          onClick={() => window.location.assign("/login")}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-gray-primary bg-white py-2.5 px-6 font-medium text-gray-primary transition-all duration-200 hover:-translate-x-0.5 hover:-translate-y-0.5"
          style={{
            border: "0.5px solid #2aaa2a",
            boxShadow: "4px 4px 2px rgb(0, 0, 0)",
          }}
          onMouseEnter={authHoverHandlers.secondaryEnter}
          onMouseLeave={authHoverHandlers.secondaryLeave}
        >
          Return to Login
        </button>
      </div>

      <div className="flex justify-center">
        <p className="mt-2 text-xs text-slate-500">
          The provided link will expire in 10 minutes.
        </p>
      </div>
    </AuthShell>
  );
}
