// hooks/usePWAInstall.ts
"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

interface NavigatorWithStandalone extends Navigator {
  standalone?: boolean;
}

const emptySubscribe = () => () => {};
const getIsIOS = () =>
  typeof navigator !== "undefined" &&
  /iphone|ipad|ipod/.test(navigator.userAgent.toLowerCase());
const getIsStandalone = () =>
  typeof window !== "undefined" &&
  (window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as NavigatorWithStandalone).standalone === true);

let deferredPrompt: BeforeInstallPromptEvent | null = null;

export function usePWAInstall() {
  const [canInstall, setCanInstall] = useState(false);
  const isIOS = useSyncExternalStore(emptySubscribe, getIsIOS, () => false);
  const isInstalled = useSyncExternalStore(
    emptySubscribe,
    getIsStandalone,
    () => false,
  );

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      deferredPrompt = e as BeforeInstallPromptEvent;
      setCanInstall(true);
    };

    window.addEventListener("beforeinstallprompt", handler);
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);

  const install = async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    deferredPrompt = null;
    setCanInstall(false);
  };

  return {
    canInstall: canInstall && !isIOS && !isInstalled,
    isIOS,
    isInstalled,
    install,
  };
}
