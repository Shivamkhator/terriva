"use client";

import React, { useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Shield, X } from "lucide-react";

export const COOKIE_CONSENT_KEY = "terriva_cookie_consent";
export const COOKIE_CONSENT_EVENT = "terriva-cookie-consent-change";

export type CookieConsentState = {
  essential: true;
  analytics: boolean;
  updatedAt: string;
};

export function readCookieConsent(): CookieConsentState | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(COOKIE_CONSENT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CookieConsentState;
    if (typeof parsed?.analytics !== "boolean") return null;
    return parsed;
  } catch {
    return null;
  }
}

function saveCookieConsent(analytics: boolean) {
  const state: CookieConsentState = {
    essential: true,
    analytics,
    updatedAt: new Date().toISOString(),
  };
  try {
    localStorage.setItem(COOKIE_CONSENT_KEY, JSON.stringify(state));
    const secure = window.location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${COOKIE_CONSENT_KEY}=${analytics ? "all" : "essential"}; path=/; max-age=31536000; SameSite=Lax${secure}`;
    window.dispatchEvent(
      new CustomEvent(COOKIE_CONSENT_EVENT, { detail: state }),
    );
  } catch {
    // Ignore storage errors
  }
}

const subscribeConsent = (callback: () => void) => {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(COOKIE_CONSENT_EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(COOKIE_CONSENT_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
};

const getNeedsConsentSnapshot = () => readCookieConsent() === null;

export default function CookieConsent() {
  const pathname = usePathname();
  const visible = useSyncExternalStore(
    subscribeConsent,
    getNeedsConsentSnapshot,
    () => false,
  );

  if (pathname !== "/" || !visible) return null;

  const handleChoice = (analytics: boolean) => {
    saveCookieConsent(analytics);
  };

  return (
    <aside
      role="dialog"
      aria-label="Cookie consent"
      className="fixed bottom-24 left-4 right-4 z-50 mx-auto max-w-xl rounded-2xl border border-primary/20 bg-background/95 p-4 shadow-xl backdrop-blur-md md:bottom-6"
    >
      <div className="flex items-start gap-3">
        <div className="mt-0.5 rounded-xl bg-primary/10 p-2 text-primary shrink-0">
          <Shield className="h-4 w-4" />
        </div>
        <div className="flex-1 space-y-2 text-xs leading-relaxed text-gray-primary md:text-sm">
          <div className="flex items-center justify-between gap-2">
            <p className="font-bold text-primary">Your Privacy &amp; Cookies</p>
            <button
              type="button"
              onClick={() => handleChoice(false)}
              aria-label="Dismiss and use essential cookies only"
              className="rounded-lg p-1 text-gray-400 hover:bg-primary/10 hover:text-primary"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <p>
            Terriva uses essential cookies for login and Passkey Lock. Optional
            analytics cookies only run if you consent. Read our{" "}
            <Link href="/privacy" className="font-semibold text-primary underline">
              Privacy Policy
            </Link>{" "}
            and{" "}
            <Link href="/terms" className="font-semibold text-primary underline">
              Terms
            </Link>
            .
          </p>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => handleChoice(true)}
              className="rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-white transition hover:opacity-90 cursor-pointer"
            >
              Accept All
            </button>
            <button
              type="button"
              onClick={() => handleChoice(false)}
              className="rounded-xl border border-primary/25 bg-white px-4 py-2 text-xs font-semibold text-primary transition hover:bg-primary/5 cursor-pointer"
            >
              Essential Only
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
}
