"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { Button } from "./ui/button";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

interface NavigatorWithStandalone extends Navigator {
  standalone?: boolean;
}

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

export default function InstallPrompt() {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [dismissed, setDismissed] = useState(false);

  const isIOS = useSyncExternalStore(emptySubscribe, getIsIOS, () => false);
  const isInstalled = useSyncExternalStore(
    emptySubscribe,
    getIsStandalone,
    () => true,
  );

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

  if (isInstalled || dismissed) return null;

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
              onClick={() => setDismissed(true)}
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
      <div className="flex flex-col items-center">
        <p id="install-title" className="font-semibold">
          Install Terriva on Home Screen
        </p>
        <p className="font-semibold text-sm">
          Tap ⋮ and then
          <br />
          <span className="font-semibold text-sm">Add to Home Screen</span>
        </p>
      </div>
    </div>
  );
}
