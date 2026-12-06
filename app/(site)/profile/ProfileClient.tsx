"use client";

import React, {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { Session } from "next-auth";
import { signOut } from "next-auth/react";
import { useRouter } from "next/navigation";
import { Blobatar } from "@blobatar/react";
import "blobatar/motion.css";

import { toast } from "sonner";
import {
  AlertTriangle,
  CalendarDays,
  Droplets,
  Lock,
  LogOut,
  Minus,
  Plus,
  RotateCcw,
  Save,
  ShieldCheck,
  Trash2,
  Unlock,
  User as UserIcon,
} from "lucide-react";
import { clearLockState } from "@/lib/passkeyLock";
import {
  fetchAllUserDataInParallel,
  getCachedCycleData,
  getCachedPasskeyInfo,
  redirectToLoginOnExpiredSession,
  setCachedCycleData,
  setCachedPasskeyInfo,
  shouldRevalidateCache,
} from "@/lib/clientCache";
import { Button } from "@/components/ui/button";
import {
  Tabs,
  TabsContent,
  TabsContents,
  TabsList,
  TabsTrigger,
} from "@/components/animate-ui/components/radix/tabs";
import HoldButton from "@/components/ui/hold-button";
import JellyRadio from "@/components/ui/jelly-radio";
import WakeSlider from "@/components/ui/wake-slider";
import { InfoTooltip } from "@/components/ui/info-tooltip";
import type { SerializedCycleInsight } from "@/lib/userData";

type ProfileClientProps = {
  user: Session["user"];
  initialTab?: "account" | "customize";
  initialPreferences?: {
    emailNotifications: boolean;
    defaultCycleLength: number;
    defaultPeriodLength: number;
  };
  initialInsights?: SerializedCycleInsight;
  passkeyCount?: number;
  flowCount?: number;
};

const CYCLE_PRESETS = [26, 28, 30, 32, 35];
const PERIOD_PRESETS = [3, 4, 5, 6, 7];

// Worldwide clinical norms (ACOG)
const SAFE_CYCLE_MIN = 21;
const SAFE_CYCLE_MAX = 35;
const SAFE_PERIOD_MIN = 2;
const SAFE_PERIOD_MAX = 7;

const EMAIL_LOCK_COOKIE = "terriva_email_lock";
const CUSTOMIZE_LOCK_COOKIE = "terriva_customize_lock";

function readLockCookie(name: string): boolean {
  if (typeof document === "undefined") return false;
  return document.cookie
    .split(";")
    .some((part) => part.trim() === `${name}=1`);
}

function writeLockCookie(name: string, eventName: string, locked: boolean) {
  if (typeof document === "undefined") return;
  if (locked) {
    document.cookie = `${name}=1; path=/; max-age=31536000; SameSite=Lax`;
  } else {
    document.cookie = `${name}=; path=/; max-age=0; SameSite=Lax`;
  }
  window.dispatchEvent(new Event(eventName));
}

const subscribeEmailLock = (callback: () => void) => {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("terriva-email-lock-change", callback);
  return () =>
    window.removeEventListener("terriva-email-lock-change", callback);
};

const subscribeCustomizeLock = (callback: () => void) => {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("terriva-customize-lock-change", callback);
  return () =>
    window.removeEventListener("terriva-customize-lock-change", callback);
};

export default function ProfileClient({
  user,
  initialTab = "account",
  initialPreferences,
  initialInsights,
  passkeyCount = 0,
  flowCount = 0,
}: ProfileClientProps) {
  const router = useRouter();

  const [emailEnabled, setEmailEnabled] = React.useState(
    initialPreferences?.emailNotifications ?? false,
  );
  const [savingEmailPref, setSavingEmailPref] = React.useState(false);

  const emailLocked = useSyncExternalStore(
    subscribeEmailLock,
    () => readLockCookie(EMAIL_LOCK_COOKIE),
    () => false,
  );
  const customizeLocked = useSyncExternalStore(
    subscribeCustomizeLock,
    () => readLockCookie(CUSTOMIZE_LOCK_COOKIE),
    () => false,
  );

  const [loadingProfile, setLoadingProfile] = useState(!initialPreferences);
  const [cycleLength, setCycleLength] = useState(
    initialPreferences?.defaultCycleLength ?? 28,
  );
  const [periodLength, setPeriodLength] = useState(
    initialPreferences?.defaultPeriodLength ?? 5,
  );
  const [savedCycleLength, setSavedCycleLength] = useState(
    initialPreferences?.defaultCycleLength ?? 28,
  );
  const [savedPeriodLength, setSavedPeriodLength] = useState(
    initialPreferences?.defaultPeriodLength ?? 5,
  );
  const [savingCycleDefaults, setSavingCycleDefaults] = useState(false);
  const [deletingData, setDeletingData] = useState(false);
  const [insights, setInsights] = useState<SerializedCycleInsight>(
    initialInsights ?? null,
  );
  const [loggedFlowCount, setLoggedFlowCount] = useState<number>(flowCount);
  const [activePasskeyCount, setActivePasskeyCount] =
    useState<number>(passkeyCount);
  const autosaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (initialInsights !== undefined) {
      setInsights(initialInsights);
    }
  }, [initialInsights]);

  useEffect(() => {
    if (flowCount > 0) {
      setLoggedFlowCount(flowCount);
    }
  }, [flowCount]);

  useEffect(() => {
    if (passkeyCount > 0) {
      setActivePasskeyCount(passkeyCount);
    }
  }, [passkeyCount]);

  const avatarSeed =
    user?.email?.trim().toLowerCase() || user?.id || "terriva-user";
  const emailHandle = user?.email?.split("@")[0] || "";

  useEffect(() => {
    if (!user?.id) return;
    if (passkeyCount > 0) {
      setCachedPasskeyInfo(user.id, {
        hasPasskeys: true,
        count: passkeyCount,
      });
    }
    if (initialPreferences || initialInsights !== undefined) {
      setCachedCycleData(user.id, {
        ...(initialPreferences ? { preferences: initialPreferences } : {}),
        ...(initialInsights !== undefined ? { insights: initialInsights } : {}),
      });
    }
  }, [initialInsights, initialPreferences, passkeyCount, user?.id]);

  useEffect(() => {
    if (initialPreferences || !user?.email) {
      setLoadingProfile(false);
      return;
    }

    const userId = user?.id;
    const cachedData = getCachedCycleData(userId);
    const cachedPasskey = getCachedPasskeyInfo(userId);

    const hasCachedPrefs = Boolean(cachedData?.preferences);
    const hasCachedInsights = cachedData?.insights !== undefined;
    const hasCachedFlows = Boolean(cachedData?.flows);
    const hasCachedPasskey = Boolean(cachedPasskey);

    if (cachedData?.preferences) {
      const prefs = cachedData.preferences;
      setEmailEnabled(Boolean(prefs.emailNotifications));
      setCycleLength(prefs.defaultCycleLength);
      setSavedCycleLength(prefs.defaultCycleLength);
      setPeriodLength(prefs.defaultPeriodLength);
      setSavedPeriodLength(prefs.defaultPeriodLength);
      setLoadingProfile(false);
    }

    if (hasCachedInsights) {
      setInsights(cachedData?.insights ?? null);
    }

    if (cachedData?.flows) {
      setLoggedFlowCount(cachedData.flows.length);
    }

    if (cachedPasskey) {
      setActivePasskeyCount(cachedPasskey.count);
    }

    const allCached =
      hasCachedPrefs &&
      hasCachedInsights &&
      hasCachedFlows &&
      hasCachedPasskey;

    if (allCached && !shouldRevalidateCache(cachedData)) {
      return;
    }

    if (!userId) {
      setLoadingProfile(false);
      return;
    }

    let active = true;
    const loadOrRevalidate = async () => {
      try {
        const fetched = await fetchAllUserDataInParallel(userId, {
          includePeriods: false,
          includeFlows: true,
          includeInsights: true,
          includePreferences: true,
          includePasskeyCheck: true,
        });
        if (!active) return;

        if (fetched.unauthorized) {
          redirectToLoginOnExpiredSession(router);
          return;
        }

        if (fetched.preferences) {
          setEmailEnabled(Boolean(fetched.preferences.emailNotifications));
          setCycleLength(fetched.preferences.defaultCycleLength);
          setSavedCycleLength(fetched.preferences.defaultCycleLength);
          setPeriodLength(fetched.preferences.defaultPeriodLength);
          setSavedPeriodLength(fetched.preferences.defaultPeriodLength);
        }
        if (fetched.insights !== undefined) {
          setInsights(fetched.insights);
        }
        if (fetched.flows) {
          setLoggedFlowCount(fetched.flows.length);
        }
        if (fetched.passkeyInfo) {
          setActivePasskeyCount(fetched.passkeyInfo.count);
        }
      } catch {
        if (!hasCachedPrefs) {
          toast.error("Failed to load profile preferences");
        }
      } finally {
        if (active) setLoadingProfile(false);
      }
    };

    void loadOrRevalidate();
    return () => {
      active = false;
    };
  }, [initialPreferences, router, user]);

  const hasCycleChanges =
    cycleLength !== savedCycleLength || periodLength !== savedPeriodLength;

  const isCycleOutOfRange =
    cycleLength < SAFE_CYCLE_MIN || cycleLength > SAFE_CYCLE_MAX;
  const isPeriodOutOfRange =
    periodLength < SAFE_PERIOD_MIN || periodLength > SAFE_PERIOD_MAX;
  const isOutOfSafeRange = isCycleOutOfRange || isPeriodOutOfRange;

  const rangeWarningTitle =
    isCycleOutOfRange && isPeriodOutOfRange
      ? "Cycle (21–35d) & period (2–7d) outside typical range"
      : isCycleOutOfRange
        ? "Cycle length outside typical range (21–35 days)"
        : "Period length outside typical range (2–7 days)";

  const saveCycleDefaults = useCallback(
    async (nextCycle: number, nextPeriod: number) => {
      setSavingCycleDefaults(true);
      try {
        const res = await fetch("/api/user/me", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            defaultCycleLength: nextCycle,
            defaultPeriodLength: nextPeriod,
          }),
        });

        if (res.status === 401) {
          redirectToLoginOnExpiredSession(router);
          return;
        }

        if (!res.ok) {
          const err = await res.json().catch(() => null);
          toast.error(err?.error || "Failed to save preferences");
          return;
        }

        const data = await res.json();
        setSavedCycleLength(data.defaultCycleLength);
        setSavedPeriodLength(data.defaultPeriodLength);
        if (user?.id) {
          setCachedCycleData(user.id, {
            preferences: {
              emailNotifications: data.emailNotifications,
              defaultCycleLength: data.defaultCycleLength,
              defaultPeriodLength: data.defaultPeriodLength,
            },
          });
          void fetchAllUserDataInParallel(user.id, {
            includePeriods: false,
            includeFlows: false,
            includeInsights: true,
          }).then((res) => {
            if (res.unauthorized) {
              redirectToLoginOnExpiredSession(router);
            } else if (res.insights !== undefined) {
              setInsights(res.insights);
            }
          });
        }
        toast.success("Preferences auto-saved");
      } catch {
        toast.error("Something went wrong saving preferences");
      } finally {
        setSavingCycleDefaults(false);
      }
    },
    [router, user?.id],
  );

  // 1-second debounced autosave when cycle or period length changes
  useEffect(() => {
    if (loadingProfile || customizeLocked || !hasCycleChanges) return;

    if (autosaveTimerRef.current) {
      clearTimeout(autosaveTimerRef.current);
    }

    autosaveTimerRef.current = setTimeout(() => {
      saveCycleDefaults(cycleLength, periodLength);
    }, 1000);

    return () => {
      if (autosaveTimerRef.current) {
        clearTimeout(autosaveTimerRef.current);
      }
    };
  }, [
    cycleLength,
    periodLength,
    hasCycleChanges,
    loadingProfile,
    customizeLocked,
    saveCycleDefaults,
  ]);

  const handleManualSave = () => {
    if (customizeLocked) return;
    if (autosaveTimerRef.current) {
      clearTimeout(autosaveTimerRef.current);
    }
    saveCycleDefaults(cycleLength, periodLength);
  };

  const handleResetDefaults = () => {
    if (customizeLocked) return;
    setCycleLength(28);
    setPeriodLength(5);
  };

  const handleDeleteData = async () => {
    setDeletingData(true);
    try {
      const res = await fetch("/api/user/data", { method: "DELETE" });
      if (res.status === 401) {
        redirectToLoginOnExpiredSession(router);
        return;
      }
      if (!res.ok) {
        const err = await res.json().catch(() => null);
        toast.error(err?.error || "Failed to delete cycle data");
        return;
      }

      if (typeof window !== "undefined") {
        for (let i = localStorage.length - 1; i >= 0; i--) {
          const key = localStorage.key(i);
          if (key?.startsWith("daily-suggestion-")) {
            localStorage.removeItem(key);
          }
        }
      }

      setInsights(null);
      setLoggedFlowCount(0);
      if (user?.id) {
        setCachedCycleData(user.id, {
          periods: [],
          flows: [],
          insights: null,
        });
      }
      toast.success("All cycle data deleted");
    } catch {
      toast.error("Something went wrong deleting data");
    } finally {
      setDeletingData(false);
    }
  };

  const handleLogout = () => {
    clearLockState({ clearCaches: true });
    if (typeof window !== "undefined") {
      sessionStorage.removeItem("terriva_home_redirect_done");
    }
    signOut();
  };

  return (
    <div className="min-h-screen">
      <div className="flex w-full max-w-5xl mx-auto flex-col gap-2 p-4 md:p-8">
        {/* Header */}
        <div className="relative mb-4 overflow-hidden rounded-2xl bg-primary p-8 text-white">
          <div className="pointer-events-none absolute -top-1/2 -right-[10%] h-[200px] w-[300px] rounded-full bg-white/10" />
          <div className="pointer-events-none absolute -bottom-[30%] -left-[5%] h-[200px] w-[200px] rounded-full bg-white/10" />

          <div className="relative z-10 flex flex-col items-start justify-between gap-4 md:flex-row md:items-center">
            <div className="flex items-center gap-4">
              <Blobatar
                name={avatarSeed}
                size={64}
                traits={{
    shape: [0.11, 0.35, 0.54, 0.933, 0.99],
    "eye.rx": 0.999,
    "eye.ratio": 0.999,
  }}
                background={false}
                animate="always"
                className="shrink-0"
              />
              <div>
                <div className="mb-1 text-2xl md:text-3xl font-semibold">
                  Profile
                </div>
                <p className="opacity-70 text-sm">{emailHandle}</p>
              </div>
            </div>

            
          </div>
        </div>

        {/* Main Tabs: Account + Customize */}
        <Tabs defaultValue={initialTab} className="w-full mb-24">
          <TabsList className="w-full bg-white/80 backdrop-blur-sm">
            <TabsTrigger
              value="account"
              className="text-gray-primary data-[state=active]:text-primary rounded-2xl flex items-center gap-1.5"
            >
              <UserIcon className="h-3.5 w-3.5" />
              Account
            </TabsTrigger>
            <TabsTrigger
              value="customize"
              className="text-gray-primary data-[state=active]:text-primary rounded-2xl flex items-center gap-1.5"
            >
              <CalendarDays className="h-3.5 w-3.5" />
              Customize
            </TabsTrigger>
          </TabsList>

          <TabsContents>
            {/* TAB 1: ACCOUNT */}
            <TabsContent value="account">
              <div className="bg-white/80 backdrop-blur-sm border border-pink-100 rounded-2xl p-4 md:p-6 flex flex-col justify-between gap-6">
                <div className="space-y-3">
                  <h3 className="font-semibold text-gray-500 flex items-center gap-2">
                    <UserIcon className="h-4 w-4 text-pink-500" />
                    Account
                  </h3>

                  <div className="p-3 bg-linear-to-r from-pink-50 to-purple-50 rounded-xl border-2 border-pink-100 grid grid-cols-2 gap-2">
                    <div className="p-2.5 rounded-lg bg-white/70 border border-pink-100">
                      <p className="text-[11px] uppercase text-gray-400 font-bold">
                        Logged Periods
                      </p>
                      <p className="font-semibold text-base text-gray-700 mt-0.5">
                        {insights ? insights.totalPeriods : "No data"}
                      </p>
                    </div>
                    <div className="p-2.5 rounded-lg bg-white/70 border border-pink-100">
                      <p className="text-[11px] uppercase text-gray-400 font-bold">
                        Logged Flows
                      </p>
                      <p className="font-semibold text-base text-gray-700 mt-0.5">
                        {loggedFlowCount > 0 ? loggedFlowCount : "No data"}
                      </p>
                    </div>
                    <div className="col-span-2 p-2.5 rounded-lg bg-white/70 border border-pink-100 flex items-center justify-between">
                      <span className="text-[11px] uppercase text-gray-400 font-bold flex items-center gap-1.5">
                        <ShieldCheck className="h-3.5 w-3.5 text-primary" />
                        Passkey Lock
                      </span>
                      <span className="font-semibold text-sm text-primary">
                        {activePasskeyCount > 0 ? `${activePasskeyCount} active` : "Not set"}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-pink-100 flex flex-col gap-4">
                  <HoldButton
                    doneLabel="Logging out..."
                    icon={<LogOut className="h-4 w-4" />}
                    doneIcon={<LogOut className="h-4 w-4" />}
                    backgroundColor="#fef2f2"
                    fillColor="#dc2626"
                    textColor="#dc2626"
                    fillTextColor="#ffffff"
                    size="md"
                    radius={12}
                    fillDirection="right"
                    holdTime={1200}
                    releaseTime={200}
                    pressScale={0.97}
                    wave
                    waveAmplitude={6}
                    glow
                    resetAfter={4000}
                    onHold={handleLogout}
                    onTap={() => toast.info("Hold for 1.2s to logout")}
                    className="w-full"
                    style={{
                      "--hb-shadow": "inset 0 0 0 1px #fecaca",
                    }}
                  >
                    Hold to logout
                  </HoldButton>

                  <HoldButton
                    doneLabel="All data deleted"
                    icon={<Trash2 className="h-4 w-4" />}
                    doneIcon={<Trash2 className="h-4 w-4" />}
                    backgroundColor="#18181b"
                    fillColor="#000000"
                    textColor="#f4f4f5"
                    fillTextColor="#ffffff"
                    size="md"
                    radius={12}
                    fillDirection="right"
                    holdTime={4000}
                    releaseTime={200}
                    pressScale={0.97}
                    wave
                    waveAmplitude={6}
                    glow
                    resetAfter={2500}
                    disabled={deletingData}
                    onHold={handleDeleteData}
                    onTap={() =>
                      toast.info("Hold for 4s to delete all cycle data")
                    }
                    className="w-full"
                    style={{
                      "--hb-shadow":
                        "inset 0 0 0 1px rgba(255, 255, 255, 0.12)",
                    }}
                  >
                    {deletingData ? "Deleting data..." : "Hold to delete data"}
                  </HoldButton>
                </div>
              </div>
            </TabsContent>

            {/* TAB 2: CUSTOMIZE */}
            <TabsContent value="customize">
              <div className="bg-white/80 backdrop-blur-sm border border-pink-100 rounded-2xl p-4 md:p-6 flex flex-col justify-between gap-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <h3 className="font-semibold text-gray-500 flex items-center gap-2">
                  <CalendarDays className="h-4 w-4 text-pink-500" />
                  Customize
                </h3>
                <InfoTooltip
                  label="Customize"
                  text="Baseline cycle and period lengths used for predictions before 2+ cycles are logged. Auto-saves after 1s."
                  align="left"
                  placement="bottom"
                />
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    writeLockCookie(
                      CUSTOMIZE_LOCK_COOKIE,
                      "terriva-customize-lock-change",
                      !customizeLocked,
                    )
                  }
                  title={
                    customizeLocked ? "Unlock customize" : "Lock customize"
                  }
                  aria-label={
                    customizeLocked ? "Unlock customize" : "Lock customize"
                  }
                  className={`inline-flex items-center justify-center h-8 w-8 rounded-full border transition cursor-pointer ${
                    customizeLocked
                      ? "bg-primary/10 border-primary/30 text-primary"
                      : "bg-white border-gray-200 text-gray-400 hover:text-gray-600"
                  }`}
                >
                  {customizeLocked ? (
                    <Lock className="h-3 w-3" />
                  ) : (
                    <Unlock className="h-3 w-3" />
                  )}
                </button>

                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleResetDefaults}
                  disabled={
                    loadingProfile ||
                    customizeLocked ||
                    (cycleLength === 28 && periodLength === 5)
                  }
                  className="text-xs text-gray-primary hover:text-primary shrink-0 disabled:text-gray-400 disabled:opacity-100"
                >
                  <RotateCcw className="h-3 w-3 mr-1.5" />
                  Reset
                </Button>
              </div>
            </div>

            {loadingProfile ? (
              <div className="flex flex-col items-center justify-center h-64">
                <video
                  src="/Loader.webm"
                  className="mx-auto w-14 h-14"
                  autoPlay
                  loop
                  muted
                />
              </div>
            ) : (
              <div className="space-y-4">
                {/* Email Reminders */}
                <div
                  className={`rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 flex items-center justify-between gap-2 transition-opacity ${
                    customizeLocked ? "opacity-60 pointer-events-none" : ""
                  }`}
                >
                  <div>
                    <p className="text-sm font-semibold text-primary">
                      Reminders
                    </p>
                    <p className="text-xs text-gray-primary">
                      Get notified before period starts
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {!customizeLocked && (
                      <button
                        type="button"
                        onClick={() =>
                          writeLockCookie(
                            EMAIL_LOCK_COOKIE,
                            "terriva-email-lock-change",
                            !emailLocked,
                          )
                        }
                        title={
                          emailLocked
                            ? "Unlock reminder toggle"
                            : "Lock reminder toggle"
                        }
                        aria-label={
                          emailLocked
                            ? "Unlock reminder toggle"
                            : "Lock reminder toggle"
                        }
                        className={`inline-flex items-center justify-center h-8 w-8 rounded-full border transition cursor-pointer ${
                          emailLocked
                            ? "bg-primary/10 border-primary/30 text-primary"
                            : "bg-white border-gray-200 text-gray-400 hover:text-gray-600"
                        }`}
                      >
                        {emailLocked ? (
                          <Lock className="h-3 w-3" />
                        ) : (
                          <Unlock className="h-3 w-3" />
                        )}
                      </button>
                    )}

                    <button
                      onClick={async () => {
                        if (emailLocked || customizeLocked) return;
                        const next = !emailEnabled;
                        setEmailEnabled(next);
                        setSavingEmailPref(true);

                        try {
                          const res = await fetch(
                            "/api/user/email-preference",
                            {
                              method: "POST",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({ enabled: next }),
                            },
                          );

                          if (res.status === 401) {
          redirectToLoginOnExpiredSession(router);
          return;
        }

        if (!res.ok) {
                            // rollback on failure
                            setEmailEnabled(!next);
                          } else {
                            if (user?.id) {
                              setCachedCycleData(user.id, {
                                preferences: {
                                  emailNotifications: next,
                                  defaultCycleLength: savedCycleLength,
                                  defaultPeriodLength: savedPeriodLength,
                                },
                              });
                            }
                          }
                        } catch {
                          setEmailEnabled(!next);
                        } finally {
                          setSavingEmailPref(false);
                        }
                      }}
                      disabled={savingEmailPref || emailLocked || customizeLocked}
                      className={`relative inline-flex h-6 w-11 items-center rounded-full transition
    ${emailEnabled ? "bg-primary" : "bg-gray-primary opacity-30"}
    ${savingEmailPref || emailLocked || customizeLocked ? "cursor-not-allowed opacity-45" : "cursor-pointer"}
  `}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white transition
      ${emailEnabled ? "translate-x-6" : "translate-x-1"}
    `}
                      />
                    </button>
                  </div>
                </div>

                {/* Cycle Length */}
                <div
                  className={`bg-linear-to-r from-pink-50 to-purple-50 rounded-xl p-4 border-2 border-pink-100 space-y-3 transition-opacity ${
                    customizeLocked ? "opacity-60 pointer-events-none" : ""
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <CalendarDays className="h-4 w-4 text-pink-500" />
                      <span className="text-sm font-semibold text-primary">
                        Cycle Length
                      </span>
                      <InfoTooltip
                        label="Cycle Length"
                        text="Days from Day 1 of one period to Day 1 of the next. Worldwide typical range: 21–35 days (global avg ~28 days)."
                        align="left"
                      />
                    </div>
                    <span
                      className={`px-3 py-0.5 rounded-full bg-white border text-sm font-bold whitespace-nowrap ${
                        isCycleOutOfRange
                          ? "border-red-300 text-red-600"
                          : "border-pink-200 text-primary"
                      }`}
                    >
                      {cycleLength} days
                    </span>
                  </div>

                  <div className="flex items-center gap-3">
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      onClick={() => setCycleLength((v) => Math.max(15, v - 1))}
                      disabled={customizeLocked || cycleLength <= 15}
                      className="h-8 w-8 rounded-full border-pink-200 bg-white shrink-0 disabled:bg-gray-100 disabled:text-gray-400 disabled:opacity-100"
                      aria-label="Decrease cycle length"
                    >
                      <Minus className="h-3 w-3" />
                    </Button>

                    <WakeSlider
                      value={Math.min(45, Math.max(21, cycleLength))}
                      min={21}
                      max={45}
                      step={1}
                      bars={18}
                      autoBars
                      height={56}
                      restHeight={18}
                      gap={3}
                      fillColor="#2f4f4f"
                      trackColor="#f3d5e3"
                      crestColor="#ec4899"
                      ariaLabel="Cycle length"
                      className="flex-1 min-w-0"
                      disabled={customizeLocked}
                      onChange={(v) => setCycleLength(v)}
                    />

                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      onClick={() => setCycleLength((v) => Math.min(60, v + 1))}
                      disabled={customizeLocked || cycleLength >= 60}
                      className="h-8 w-8 rounded-full border-pink-200 bg-white shrink-0 disabled:bg-gray-100 disabled:text-gray-400 disabled:opacity-100"
                      aria-label="Increase cycle length"
                    >
                      <Plus className="h-3 w-3" />
                    </Button>
                  </div>

                  <JellyRadio
                    fullWidth
                    size="md"
                    gap={4}
                    radius={10}
                    swell={0.12}
                    barge={3}
                    shrink={0.04}
                    ariaLabel="Cycle length presets"
                    disabled={customizeLocked}
                    chipColor="#ffffff"
                    textColor="#5a5a5a"
                    activeColor="#2f4f4f"
                    activeTextColor="#ffffff"
                    borderColor="#fbcfe8"
                    activeBorderColor="#2f4f4f"
                    value={String(cycleLength)}
                    onChange={(v) => setCycleLength(Number(v))}
                    items={CYCLE_PRESETS.map((preset) => ({
                      value: String(preset),
                      label: `${preset}d`,
                    }))}
                  />
                </div>

                {/* Period Length */}
                <div
                  className={`bg-linear-to-r from-pink-50 to-purple-50 rounded-xl p-4 border-2 border-pink-100 space-y-3 transition-opacity ${
                    customizeLocked ? "opacity-60 pointer-events-none" : ""
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <Droplets className="h-4 w-4 text-pink-500" />
                      <span className="text-sm font-semibold text-primary">
                        Period Length
                      </span>
                      <InfoTooltip
                        label="Period Length"
                        text="Number of bleeding days per period. Worldwide typical range: 2–7 days (avg 3–5 days)."
                        align="left"
                      />
                    </div>
                    <span
                      className={`px-3 py-0.5 rounded-full bg-white border text-sm font-bold whitespace-nowrap ${
                        isPeriodOutOfRange
                          ? "border-red-300 text-red-600"
                          : "border-pink-200 text-primary"
                      }`}
                    >
                      {periodLength} {periodLength === 1 ? "day" : "days"}
                    </span>
                  </div>

                  <div className="flex items-center gap-3">
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      onClick={() => setPeriodLength((v) => Math.max(1, v - 1))}
                      disabled={customizeLocked || periodLength <= 1}
                      className="h-8 w-8 rounded-full border-pink-200 bg-white shrink-0 disabled:bg-gray-100 disabled:text-gray-400 disabled:opacity-100"
                      aria-label="Decrease period length"
                    >
                      <Minus className="h-3 w-3" />
                    </Button>

                    <WakeSlider
                      value={Math.min(10, Math.max(2, periodLength))}
                      min={2}
                      max={10}
                      step={1}
                      bars={18}
                      autoBars
                      height={56}
                      restHeight={18}
                      gap={3}
                      fillColor="#2f4f4f"
                      trackColor="#f3d5e3"
                      crestColor="#ec4899"
                      ariaLabel="Period length"
                      className="flex-1 min-w-0"
                      disabled={customizeLocked}
                      onChange={(v) => setPeriodLength(v)}
                    />

                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      onClick={() =>
                        setPeriodLength((v) => Math.min(15, v + 1))
                      }
                      disabled={customizeLocked || periodLength >= 15}
                      className="h-8 w-8 rounded-full border-pink-200 bg-white shrink-0 disabled:bg-gray-100 disabled:text-gray-400 disabled:opacity-100"
                      aria-label="Increase period length"
                    >
                      <Plus className="h-3 w-3" />
                    </Button>
                  </div>

                  <JellyRadio
                    fullWidth
                    size="md"
                    gap={4}
                    radius={10}
                    swell={0.12}
                    barge={3}
                    shrink={0.04}
                    ariaLabel="Period length presets"
                    disabled={customizeLocked}
                    chipColor="#ffffff"
                    textColor="#5a5a5a"
                    activeColor="#2f4f4f"
                    activeTextColor="#ffffff"
                    borderColor="#fbcfe8"
                    activeBorderColor="#2f4f4f"
                    value={String(periodLength)}
                    onChange={(v) => setPeriodLength(Number(v))}
                    items={PERIOD_PRESETS.map((preset) => ({
                      value: String(preset),
                      label: `${preset}d`,
                    }))}
                  />
                </div>

                {/* Reserved fixed-height slot so card height never shifts */}
                <div className="min-h-[60px] flex items-center">
                  {isOutOfSafeRange ? (
                    <div className="w-full rounded-xl border-2 border-red-300 bg-red-50 px-4 py-2.5 flex items-start gap-2.5 text-red-700">
                      <AlertTriangle className="h-4 w-4 text-red-600 mt-0.5 shrink-0" />
                      <div className="text-xs leading-snug">
                        <p className="font-semibold text-red-800">
                          {rangeWarningTitle}
                        </p>
                        <p className="mt-0.5">
                          Are you sure? If this pattern is constant, kindly
                          contact a doctor.
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="w-full rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-2.5 flex items-center gap-2 text-xs text-emerald-700">
                      <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" />
                      <span>
                        Within typical clinical range (21–35d cycle · 2–7d
                        period).
                      </span>
                    </div>
                  )}
                </div>

                <Button
                  onClick={handleManualSave}
                  disabled={
                    customizeLocked || !hasCycleChanges || savingCycleDefaults
                  }
                  className="w-full h-11 bg-primary text-white cursor-pointer disabled:bg-gray-300 disabled:text-gray-500 disabled:opacity-100 disabled:cursor-not-allowed"
                >
                  {savingCycleDefaults ? (
                    <span className="flex items-center gap-2">
                      <span className="animate-spin h-4 w-4 border-2 border-white border-t-transparent rounded-full" />
                      Saving...
                    </span>
                  ) : (
                    <>
                      <Save className="h-4 w-4 mr-2" />
                      {hasCycleChanges ? "Auto-saving..." : "Saved"}
                    </>
                  )}
                </Button>
              </div>
            )}
              </div>
            </TabsContent>
          </TabsContents>
        </Tabs>
      </div>
    </div>
  );
}
