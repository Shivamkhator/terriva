"use client";

import React, { useEffect, useState } from "react";
import { Session } from "next-auth";
import { signOut } from "next-auth/react";
import { useRouter } from "next/navigation";
import { Blobatar } from "@blobatar/react";
import { toast } from "sonner";
import {
  CalendarDays,
  ChevronRightIcon,
  Droplets,
  LogOut,
  Minus,
  Plus,
  RotateCcw,
  Save,
  Sparkles,
  User as UserIcon,
} from "lucide-react";
import { clearLockState } from "@/lib/passkeyLock";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";

type ProfileClientProps = {
  user: Session["user"];
  initialPreferences?: {
    emailNotifications: boolean;
    defaultCycleLength: number;
    defaultPeriodLength: number;
  };
};

const CYCLE_PRESETS = [26, 28, 30, 32, 35];
const PERIOD_PRESETS = [3, 4, 5, 6, 7];
const AVATAR_TRAITS = { shape: [0.1, 0.35] };

export default function ProfileClient({
  user,
  initialPreferences,
}: ProfileClientProps) {
  const router = useRouter();

  const [emailEnabled, setEmailEnabled] = React.useState(
    initialPreferences?.emailNotifications ?? false,
  );
  const [savingEmailPref, setSavingEmailPref] = React.useState(false);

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

  const avatarSeed = user?.email || user?.id || "terriva-user";

  useEffect(() => {
    if (initialPreferences || !user?.email) {
      setLoadingProfile(false);
      return;
    }

    fetch("/api/user/me")
      .then(async (res) => {
        if (!res.ok) return null;
        const text = await res.text();
        return text ? JSON.parse(text) : null;
      })
      .then((data) => {
        if (!data) return;
        setEmailEnabled(Boolean(data.emailNotifications));
        if (typeof data.defaultCycleLength === "number") {
          setCycleLength(data.defaultCycleLength);
          setSavedCycleLength(data.defaultCycleLength);
        }
        if (typeof data.defaultPeriodLength === "number") {
          setPeriodLength(data.defaultPeriodLength);
          setSavedPeriodLength(data.defaultPeriodLength);
        }
      })
      .catch((err) => {
        console.error("Failed to load user profile:", err);
      })
      .finally(() => {
        setLoadingProfile(false);
      });
  }, [initialPreferences, user]);

  const hasCycleChanges =
    cycleLength !== savedCycleLength || periodLength !== savedPeriodLength;

  const estimatedOvulationDay = Math.max(1, cycleLength - 14);

  const handleSaveCycleDefaults = async () => {
    setSavingCycleDefaults(true);
    try {
      const res = await fetch("/api/user/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          defaultCycleLength: cycleLength,
          defaultPeriodLength: periodLength,
        }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => null);
        toast.error(err?.error || "Failed to save cycle details");
        return;
      }

      const data = await res.json();
      setCycleLength(data.defaultCycleLength);
      setPeriodLength(data.defaultPeriodLength);
      setSavedCycleLength(data.defaultCycleLength);
      setSavedPeriodLength(data.defaultPeriodLength);
      toast.success("Cycle date details updated");
    } catch (error) {
      console.error("Error saving cycle defaults:", error);
      toast.error("Something went wrong saving preferences");
    } finally {
      setSavingCycleDefaults(false);
    }
  };

  const handleResetDefaults = () => {
    setCycleLength(28);
    setPeriodLength(5);
  };

  const handleLogout = () => {
    clearLockState();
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

          <div className="relative z-10">
            <div className="flex flex-col items-start justify-between gap-4 md:flex-row md:items-center">
              <div className="flex items-center gap-4">
                <Blobatar
                  name={avatarSeed}
                  size={60}
                  background="circle"
                  traits={AVATAR_TRAITS}
                  className="rounded-full ring-2 ring-white/30 shrink-0"
                  alt="Your Terriva avatar"
                />
                <div>
                  <div className="mb-1 text-2xl md:text-3xl font-semibold">
                    {user?.name || "Your Profile"}
                  </div>
                  <p className="opacity-70 text-sm">
                    {user?.email || "Manage your Terriva preferences"}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 text-left md:text-right">
                <Button
                  onClick={() => router.push("/dashboard")}
                  className="bg-white/20 hover:bg-white/30 text-white font-medium h-10 flex items-center gap-2"
                >
                  Dashboard
                  <ChevronRightIcon className="hidden md:block h-4 w-4" />
                </Button>
              </div>
            </div>
          </div>
        </div>

        {/* Email Reminders (exact copy moved from DashboardClient) */}
        <div className="mb-4 rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 flex items-center justify-between">
          <div>
            <p className="text-sm font-semibold text-primary">
              Email reminders
            </p>
            <p className="text-xs text-gray-primary">
              Get notified before your period starts
            </p>
          </div>
          <button
            onClick={async () => {
              const next = !emailEnabled;
              setEmailEnabled(next);
              setSavingEmailPref(true);

              try {
                const res = await fetch("/api/user/email-preference", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ enabled: next }),
                });

                if (!res.ok) {
                  // rollback on failure
                  setEmailEnabled(!next);
                }
              } catch {
                setEmailEnabled(!next);
              } finally {
                setSavingEmailPref(false);
              }
            }}
            disabled={savingEmailPref}
            className={`relative inline-flex h-6 w-11 items-center rounded-full transition
    ${emailEnabled ? "bg-primary" : "bg-gray-primary opacity-30"}
    ${savingEmailPref ? "cursor-not-allowed" : ""}
  `}
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white transition
      ${emailEnabled ? "translate-x-6" : "translate-x-1"}
    `}
            />
          </button>
        </div>

        {/* Main Content Grid (matching InsightsClient layout & styling) */}
        <div className="flex flex-col gap-4 lg:grid lg:grid-cols-12 mb-24">
          {/* Left Column: Account & Baseline Overview */}
          <div className="bg-white/80 backdrop-blur-sm border border-pink-100 rounded-2xl p-4 md:p-6 lg:col-span-5 flex flex-col justify-between gap-4">
            <div className="space-y-4">
              <h3 className="font-semibold text-gray-500 flex items-center gap-2">
                <UserIcon className="h-4 w-4 text-pink-500" />
                Account Overview
              </h3>

              <div className="p-4 bg-linear-to-r from-pink-50 to-purple-50 rounded-xl border-2 border-pink-100 space-y-3">
                <div className="flex items-center gap-3 pb-3 border-b border-pink-100">
                  <Blobatar
                    name={avatarSeed}
                    size={44}
                    background="circle"
                    traits={AVATAR_TRAITS}
                    className="rounded-full ring-2 ring-pink-200 shrink-0"
                    alt="Account avatar"
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-gray-800 truncate">
                      {user?.name || "Terriva Member"}
                    </p>
                    <p className="text-xs text-gray-500 truncate">
                      {user?.email || "--"}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <div className="p-2.5 rounded-lg bg-white/70 border border-pink-100">
                    <p className="text-[11px] uppercase text-gray-400 font-bold">
                      Cycle Baseline
                    </p>
                    <p className="font-semibold text-lg text-gray-700 mt-0.5">
                      {cycleLength} Days
                    </p>
                  </div>
                  <div className="p-2.5 rounded-lg bg-white/70 border border-pink-100">
                    <p className="text-[11px] uppercase text-gray-400 font-bold">
                      Period Baseline
                    </p>
                    <p className="font-semibold text-lg text-gray-700 mt-0.5">
                      {periodLength} {periodLength === 1 ? "Day" : "Days"}
                    </p>
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-pink-200 bg-pink-50 px-4 py-3">
                <p className="text-xs uppercase tracking-wide text-pink-500 mb-1 font-semibold flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5" />
                  How Defaults Work
                </p>
                <p className="text-[12px] text-pink-700 leading-relaxed">
                  Estimated ovulation around cycle day{" "}
                  <span className="font-semibold">{estimatedOvulationDay}</span>.
                  These defaults power predictions until you log 2+ completed
                  cycles, after which your real averages take over.
                </p>
              </div>
            </div>

            <div className="pt-2 border-t border-pink-100">
              <Button
                type="button"
                variant="outline"
                onClick={handleLogout}
                className="w-full h-11 border-red-200 text-red-600 hover:bg-red-50 hover:text-red-700 font-medium cursor-pointer"
              >
                <LogOut className="h-4 w-4 mr-2" />
                Logout
              </Button>
            </div>
          </div>

          {/* Right Column: Cycle & Date Details */}
          <div className="bg-white/80 backdrop-blur-sm border border-pink-100 rounded-2xl p-4 md:p-6 lg:col-span-7 flex flex-col justify-between gap-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-semibold text-gray-500 flex items-center gap-2">
                  <CalendarDays className="h-4 w-4 text-pink-500" />
                  Default Cycle & Date Details
                </h3>
                <p className="text-xs text-muted-foreground mt-1">
                  Customize the average cycle and period days you expect for
                  initial insights.
                </p>
              </div>

              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleResetDefaults}
                disabled={
                  loadingProfile || (cycleLength === 28 && periodLength === 5)
                }
                className="text-xs text-gray-primary hover:text-primary shrink-0"
              >
                <RotateCcw className="h-3.5 w-3.5 mr-1.5" />
                Reset
              </Button>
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
                {/* Expected Cycle Length */}
                <div className="bg-linear-to-r from-pink-50 to-purple-50 rounded-xl p-5 border-2 border-pink-100 space-y-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-primary flex items-center gap-1.5">
                        <CalendarDays className="h-4 w-4 text-pink-500" />
                        Expected Cycle Length
                      </p>
                      <p className="text-xs text-gray-primary mt-0.5">
                        Days from the start of one period to the next
                      </p>
                    </div>
                    <span className="px-3 py-1 rounded-full bg-white border border-pink-200 text-sm font-bold text-primary whitespace-nowrap">
                      {cycleLength} days
                    </span>
                  </div>

                  <div className="flex items-center gap-3">
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      onClick={() => setCycleLength((v) => Math.max(15, v - 1))}
                      disabled={cycleLength <= 15}
                      className="h-8 w-8 rounded-full border-pink-200 bg-white shrink-0"
                      aria-label="Decrease cycle length"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </Button>

                    <Slider
                      value={[Math.min(45, Math.max(21, cycleLength))]}
                      min={21}
                      max={45}
                      step={1}
                      onValueChange={([v]) => v != null && setCycleLength(v)}
                      className="cursor-pointer"
                    />

                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      onClick={() => setCycleLength((v) => Math.min(60, v + 1))}
                      disabled={cycleLength >= 60}
                      className="h-8 w-8 rounded-full border-pink-200 bg-white shrink-0"
                      aria-label="Increase cycle length"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </Button>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {CYCLE_PRESETS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setCycleLength(preset)}
                        className={`px-3 py-1 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                          cycleLength === preset
                            ? "bg-primary text-white border-primary"
                            : "bg-white text-gray-primary border-pink-200 hover:border-pink-400"
                        }`}
                      >
                        {preset} days
                      </button>
                    ))}
                  </div>
                </div>

                {/* Expected Period Length */}
                <div className="bg-linear-to-r from-pink-50 to-purple-50 rounded-xl p-5 border-2 border-pink-100 space-y-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-primary flex items-center gap-1.5">
                        <Droplets className="h-4 w-4 text-pink-500" />
                        Expected Period Length
                      </p>
                      <p className="text-xs text-gray-primary mt-0.5">
                        Typical number of bleeding days
                      </p>
                    </div>
                    <span className="px-3 py-1 rounded-full bg-white border border-pink-200 text-sm font-bold text-primary whitespace-nowrap">
                      {periodLength} {periodLength === 1 ? "day" : "days"}
                    </span>
                  </div>

                  <div className="flex items-center gap-3">
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      onClick={() => setPeriodLength((v) => Math.max(1, v - 1))}
                      disabled={periodLength <= 1}
                      className="h-8 w-8 rounded-full border-pink-200 bg-white shrink-0"
                      aria-label="Decrease period length"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </Button>

                    <Slider
                      value={[Math.min(10, Math.max(2, periodLength))]}
                      min={2}
                      max={10}
                      step={1}
                      onValueChange={([v]) => v != null && setPeriodLength(v)}
                      className="cursor-pointer"
                    />

                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      onClick={() => setPeriodLength((v) => Math.min(15, v + 1))}
                      disabled={periodLength >= 15}
                      className="h-8 w-8 rounded-full border-pink-200 bg-white shrink-0"
                      aria-label="Increase period length"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </Button>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {PERIOD_PRESETS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setPeriodLength(preset)}
                        className={`px-3 py-1 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                          periodLength === preset
                            ? "bg-primary text-white border-primary"
                            : "bg-white text-gray-primary border-pink-200 hover:border-pink-400"
                        }`}
                      >
                        {preset} days
                      </button>
                    ))}
                  </div>
                </div>

                <Button
                  onClick={handleSaveCycleDefaults}
                  disabled={!hasCycleChanges || savingCycleDefaults}
                  className="w-full h-12 bg-primary text-white cursor-pointer disabled:cursor-not-allowed"
                >
                  {savingCycleDefaults ? (
                    <span className="flex items-center gap-2">
                      <span className="animate-spin h-4 w-4 border-2 border-white border-t-transparent rounded-full" />
                      Saving...
                    </span>
                  ) : (
                    <>
                      <Save className="h-4 w-4 mr-2" />
                      {hasCycleChanges
                        ? "Save Date Details"
                        : "Date Details Saved"}
                    </>
                  )}
                </Button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
