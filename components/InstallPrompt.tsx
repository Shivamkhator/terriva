"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { Button } from "./ui/button";
import {
  COOKIE_CONSENT_EVENT,
  readCookieConsent,
} from "./CookieConsent";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

interface NavigatorWithStandalone extends Navigator {
  standalone?: boolean;
}

const INSTALL_DISMISSED_KEY = "terriva_install_dismissed_at";
const INSTALL_COOLDOWN_MS = 24 * 60 * 60 * 1000; // 24 hours

const emptySubscribe = () => () => {};

function getIsIOS(): boolean {
  if (typeof window === "undefined") return false;
  return /iphone|ipad|ipod/.test(window.navigator.userAgent.toLowerCase());
}

function getIsStandalone(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (window.navigator as NavigatorWithStandalone).standalone === true
  );
}

function isWithinDismissCooldown(): boolean {
  if (typeof window === "undefined") return true;
  try {
    const raw = localStorage.getItem(INSTALL_DISMISSED_KEY);
    if (!raw) return false;
    const ts = Number(raw);
    if (!Number.isFinite(ts)) return false;
    return Date.now() - ts < INSTALL_COOLDOWN_MS;
  } catch {
    return false;
  }
}

export default function InstallPrompt() {
  const pathname = usePathname();
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [dismissed, setDismissed] = useState<boolean>(() =>
    isWithinDismissCooldown(),
  );
  const [hasCookieDecision, setHasCookieDecision] = useState<boolean>(
    () => readCookieConsent() !== null,
  );

  useEffect(() => {
    const onDecision = () => setHasCookieDecision(true);
    window.addEventListener(COOKIE_CONSENT_EVENT, onDecision);
    return () => window.removeEventListener(COOKIE_CONSENT_EVENT, onDecision);
  }, []);

  const isIOS = useSyncExternalStore(emptySubscribe, getIsIOS, () => false);
  const isInstalled = useSyncExternalStore(
    emptySubscribe,
    getIsStandalone,
    () => true,
  );

  const handleDismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem(INSTALL_DISMISSED_KEY, String(Date.now()));
    } catch {
      // Ignore storage errors
    }
  };

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    window.addEventListener("beforeinstallprompt", handler);
    return () => {
      window.removeEventListener("beforeinstallprompt", handler);
    };
  }, []);

  if (isInstalled || dismissed || (pathname === "/" && !hasCookieDecision)) {
    return null;
  }

  if (deferredPrompt) {
    return (
      <div
        className="fixed bottom-24 left-1/2 z-999 w-[90%] max-w-sm -translate-x-1/2 rounded-xl bg-primary px-4 py-3 text-center text-background shadow-lg animate-in slide-in-from-bottom-3 duration-300"
        role="dialog"
        aria-labelledby="install-title"
      >
        <div className="flex flex-col items-center gap-2">
          <p id="install-title" className="font-semibold text-sm">
            Install Terriva for faster access
          </p>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="secondary"
              onClick={async () => {
                await deferredPrompt.prompt();
                await deferredPrompt.userChoice;
                setDeferredPrompt(null);
              }}
            >
              Install
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="text-background hover:bg-white/10"
              onClick={handleDismiss}
            >
              Dismiss
            </Button>
          </div>
        </div>
      </div>
    );
  }

  if (!isIOS) return null;

  return (
    <div
      className="fixed bottom-24 left-1/2 z-999 w-[90%] max-w-sm -translate-x-1/2 rounded-xl bg-primary px-4 py-3 text-center text-background shadow-lg animate-in slide-in-from-bottom-3 duration-300"
      role="dialog"
      aria-labelledby="install-title"
    >
      <div className="flex flex-col items-center gap-2">
        <p id="install-title" className="font-semibold">
          Install Terriva on Home Screen
        </p>
        <p className="font-semibold text-sm">
          Tap ⋮ and then
          <br />
          <span className="font-semibold text-sm">Add to Home Screen</span>
        </p>
        <Button
          size="sm"
          variant="ghost"
          className="text-background hover:bg-white/10"
          onClick={handleDismiss}
        >
          Dismiss
        </Button>
      </div>
    </div>
  );
}
