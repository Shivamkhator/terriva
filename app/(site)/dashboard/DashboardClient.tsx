"use client";
import React, { useState, useEffect, useMemo } from "react";
import dynamic from "next/dynamic";
import { triggerFeedback } from "@/lib/feedback";
import {
  Tabs,
  TabsContent,
  TabsContents,
  TabsList,
  TabsTrigger,
} from "@/components/animate-ui/components/radix/tabs";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import JellyRadio from "@/components/ui/jelly-radio";
import WakeSlider from "@/components/ui/wake-slider";
import {
  ChevronDown,
  ChevronRightIcon,
  Trash2,
  Calendar as CalendarIcon,
  TrendingUp,
  Activity,
  ArrowRight,
} from "lucide-react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Checkbox } from "@/components/ui/checkbox";
import { type DateRange } from "react-day-picker";
import { useRouter } from "next/navigation";
import { Session } from "next-auth";
import { toast } from "sonner";
import type {
  SerializedPeriod,
  SerializedFlow,
  SerializedCycleInsight,
} from "@/lib/userData";
import {
  fetchAllUserDataInParallel,
  getCachedCycleData,
  redirectToLoginOnExpiredSession,
  setCachedCycleData,
  shouldRevalidateCache,
} from "@/lib/clientCache";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

const Calendar = dynamic(
  () => import("@/components/ui/calendar").then((mod) => mod.Calendar),
  { ssr: false },
);

type DashboardClientProps = {
  user: Session["user"];
  initialPeriods?: SerializedPeriod[];
  initialFlows?: SerializedFlow[];
  initialInsights?: SerializedCycleInsight;
};

function formatDate(date?: Date) {
  if (!date) return "";
  return date.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function toLocalDateKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function parseCalendarDate(value: string | Date): Date {
  if (value instanceof Date) return value;
  const match = /^(\d{4})-(\d{2})-(\d{2})T00:00:00(?:\.000)?Z$/.exec(value);
  if (match) {
    return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  }
  return new Date(value);
}

const TIME_GREETINGS = {
  morning: [
    "Rise & Shine",
    "Fresh Morning Glow",
    "Morning Radiance, Sunshine",
  ],
  afternoon: [
    "Sunny Noon",
    "Midday Check-in",
    "Calm Noon, Empress",
  ],
  evening: [
    "Cozy Evening",
    "Golden Hour Vibes",
    "Evening Unwind",
  ],
  night: [
    "Peaceful Night, Moonlight",
    "Sweet Dreams, Moonlight",
    "Starlit Calm",
  ],
} as const;

function getTimeBasedGreeting(now = new Date()) {
  const hour = now.getHours();
  const pool =
    hour >= 5 && hour < 12
      ? TIME_GREETINGS.morning
      : hour >= 12 && hour < 17
        ? TIME_GREETINGS.afternoon
        : hour >= 17 && hour < 21
          ? TIME_GREETINGS.evening
          : TIME_GREETINGS.night;

  const index = (now.getDate() + hour) % pool.length;
  return pool[index];
}

interface DailyFlow {
  date: string;
  intensity: number;
}

interface Period {
  id: string;
  startDate: Date;
  endDate?: Date;
  dailyFlows: DailyFlow[];
}

const FLOW_STATES = [
  {
    value: 0,
    label: "None",
    color: "#",
    textColor: "#2A2A2A",
    sliderFill: "#64748b",
    sliderTrack: "#e2e8f0",
    sliderCrest: "#2f4f4f",
  },
  {
    value: 1,
    label: "Light",
    color: "#E9D5E1",
    textColor: "#2A2A2A",
    sliderFill: "#E9D5E1",
    sliderTrack: "#ffffff",
    sliderCrest: "#c084ac",
  },
  {
    value: 2,
    label: "Medium",
    mobileLabel: "Mid",
    color: "#FBBBCE",
    textColor: "#2A2A2A",
    sliderFill: "#FBBBCE",
    sliderTrack: "#ffffff",
    sliderCrest: "#f472b6",
  },
  {
    value: 3,
    label: "Heavy",
    mobileLabel: "High",
    color: "#FCA5AC",
    textColor: "#2A2A2A",
    sliderFill: "#FCA5AC",
    sliderTrack: "#ffffff",
    sliderCrest: "#e11d48",
  },
];

interface HistoryDayContextValue {
  flowByDateMap: Map<string, DailyFlow>;
  periodDayMap: Map<string, number>;
  selectedDate: string | null;
  onDayTap: (dateStr: string, hasFlow: boolean, isPeriodDay: boolean) => void;
  onDeleteFlow: (dateStr: string) => void;
}

const HistoryDayContext = React.createContext<HistoryDayContextValue | null>(
  null,
);

function HistoryCalendarDay(props: { day?: { date: Date } }) {
  const ctx = React.useContext(HistoryDayContext);
  const { day } = props;
  if (!day || !ctx) return <div />;

  const date = day.date;
  const dateStr = toLocalDateKey(date);
  const flow = ctx.flowByDateMap.get(dateStr);
  const flowState = flow ? FLOW_STATES[flow.intensity] : null;
  const periodDayNumber = ctx.periodDayMap.get(dateStr) ?? 0;
  const isPeriodDay = periodDayNumber > 0;
  const hasInfo = Boolean(flowState) || isPeriodDay;
  const isSelected = ctx.selectedDate === dateStr;

  return (
    <div className="relative w-full h-full flex items-center justify-center group">
      <div
        onClick={() => ctx.onDayTap(dateStr, Boolean(flowState), isPeriodDay)}
        className={`w-[95%] h-[8vh] flex items-center justify-center text-xs md:text-sm font-medium transition-all hover:scale-105 border border-gray-primary/10 rounded-md ${hasInfo ? "cursor-pointer" : "cursor-default"}`}
        style={{
          backgroundColor: flowState ? `${flowState.color}` : undefined,
          color: flowState ? flowState.textColor : undefined,
          border:
            flowState || isPeriodDay
              ? "2px solid rgba(0,0,0,0.3)"
              : undefined,
        }}
      >
        {date.getDate()}
      </div>

      {hasInfo && (
        <div
          className={`absolute bottom-full mb-2 bg-gray-900 text-white text-xs rounded-lg px-3 py-1.5 whitespace-nowrap z-10 pointer-events-auto transition-opacity items-center gap-2 ${
            date.getDay() <= 1
              ? "left-0"
              : date.getDay() >= 5
                ? "right-0"
                : "left-1/2 -translate-x-1/2"
          } ${isSelected ? "flex opacity-100" : "hidden group-hover:flex"}`}
        >
          {flowState && isPeriodDay
            ? `Day ${periodDayNumber} with ${flowState.label} Flow`
            : isPeriodDay
              ? `Day ${periodDayNumber}`
              : flowState
                ? `${flowState.label} Flow`
                : ""}

          {flowState && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                ctx.onDeleteFlow(dateStr);
              }}
              className="ml-1 p-0.5 rounded hover:bg-red-500/30 transition-colors"
              title="Delete flow data"
            >
              <Trash2 className="h-3 w-3 text-red-400" />
            </button>
          )}

          <div
            className={`absolute top-full -mt-px ${
              date.getDay() <= 1
                ? "left-4"
                : date.getDay() >= 5
                  ? "right-4"
                  : "left-1/2 -translate-x-1/2"
            }`}
          >
            <div className="border-4 border-transparent border-t-gray-900" />
          </div>
        </div>
      )}
    </div>
  );
}

export default function DashboardClient({
  user,
  initialPeriods,
  initialFlows,
  initialInsights,
}: DashboardClientProps) {
  const userId = user?.id;
  const [insights, setInsights] = React.useState<SerializedCycleInsight>(
    initialInsights ?? null,
  );
  const [, setLoadingInsights] = React.useState(initialInsights === undefined);

  React.useEffect(() => {
    if (initialInsights !== undefined) {
      setInsights(initialInsights);
    }
  }, [initialInsights]);
  const tapTrackerRef = React.useRef<{
    dateStr: string | null;
    count: number;
    timer: ReturnType<typeof setTimeout> | null;
  }>({ dateStr: null, count: 0, timer: null });
  const flowDirtyRef = React.useRef(false);
  const periodDirtyRef = React.useRef(false);
  const flowAutosaveTimerRef = React.useRef<ReturnType<
    typeof setTimeout
  > | null>(null);
  const periodAutosaveTimerRef = React.useRef<ReturnType<
    typeof setTimeout
  > | null>(null);
  const [flowDate, setFlowDate] = React.useState<Date | undefined>(undefined);
  const [flow, setFlow] = React.useState(1);
  const [openFlowDate, setOpenFlowDate] = React.useState(false);

  const [selectedDate, setSelectedDate] = React.useState<string | null>(null);

  const router = useRouter();

  // Period tracking state
  const [openStart, setOpenStart] = React.useState(false);
  const [openEnd, setOpenEnd] = React.useState(false);
  const [hasEnded, setHasEnded] = React.useState(true);
  const [dateRange, setDateRange] = React.useState<DateRange>({
    from: undefined,
    to: undefined,
  });

  const [periods, setPeriods] = React.useState<Period[]>(() =>
    initialPeriods
      ? initialPeriods.map((p) => ({
          id: p.id,
          startDate: parseCalendarDate(p.startDate),
          endDate: p.endDate ? parseCalendarDate(p.endDate) : undefined,
          dailyFlows: [],
        }))
      : [],
  );
  const [loadingPeriods, setLoadingPeriods] = React.useState(!initialPeriods);
  const [dailyFlows, setDailyFlows] = React.useState<DailyFlow[]>(() =>
    initialFlows
      ? initialFlows.map((f) => ({
          date: new Date(f.date).toISOString().split("T")[0],
          intensity: f.intensity,
        }))
      : [],
  );
  const [historyMonth, setHistoryMonth] = React.useState<Date>(new Date());

  const [greeting, setGreeting] = useState("");
  useEffect(() => {
    setGreeting(getTimeBasedGreeting());
  }, []);

  const [savingFlow, setSavingFlow] = useState(false);
  const [savingPeriod, setSavingPeriod] = useState(false);
  const [flowAutosaveCountdown, setFlowAutosaveCountdown] = useState<
    number | null
  >(null);
  const [periodAutosaveCountdown, setPeriodAutosaveCountdown] = useState<
    number | null
  >(null);

  // Confirmation dialog state
  const [deleteFlowDate, setDeleteFlowDate] = useState<string | null>(null);
  const [deletePeriodId, setDeletePeriodId] = useState<string | null>(null);

  const activePeriod = useMemo(() => {
    return periods.find((p) => !p.endDate) ?? null;
  }, [periods]);

  const activePeriodDay = useMemo(() => {
    if (!activePeriod) return null;

    const start = new Date(activePeriod.startDate);
    const today = new Date();

    start.setHours(0, 0, 0, 0);
    today.setHours(0, 0, 0, 0);

    return (
      Math.floor((today.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) +
      1
    );
  }, [activePeriod]);

  const today = React.useMemo(() => {
    const t = new Date();
    t.setHours(0, 0, 0, 0);
    return t;
  }, []);

  const skipInitialInsightsFetch = React.useRef(
    initialInsights !== undefined ||
      getCachedCycleData(userId)?.insights !== undefined,
  );

  // Sync SSR props into the 10-minute browser cache
  useEffect(() => {
    if (!userId) return;
    if (
      initialPeriods !== undefined ||
      initialFlows !== undefined ||
      initialInsights !== undefined
    ) {
      setCachedCycleData(userId, {
        ...(initialPeriods !== undefined ? { periods: initialPeriods } : {}),
        ...(initialFlows !== undefined ? { flows: initialFlows } : {}),
        ...(initialInsights !== undefined ? { insights: initialInsights } : {}),
      });
    }
  }, [initialFlows, initialInsights, initialPeriods, userId]);

  useEffect(() => {
    const needPeriods = initialPeriods === undefined;
    const needFlows = initialFlows === undefined;
    const needInsights = initialInsights === undefined;
    if (!needPeriods && !needFlows && !needInsights) {
      setLoadingPeriods(false);
      setLoadingInsights(false);
      return;
    }

    const cached = getCachedCycleData(userId);
    const hasCachedPeriods = !needPeriods || cached?.periods !== undefined;
    const hasCachedFlows = !needFlows || cached?.flows !== undefined;
    const hasCachedInsights = !needInsights || cached?.insights !== undefined;
    const hasAllCached = hasCachedPeriods && hasCachedFlows && hasCachedInsights;

    if (needPeriods && cached?.periods) {
      setPeriods(
        cached.periods.map((p) => ({
          ...p,
          startDate: parseCalendarDate(p.startDate),
          endDate: p.endDate ? parseCalendarDate(p.endDate) : undefined,
          dailyFlows: [],
        })),
      );
      setLoadingPeriods(false);
    }

    if (needFlows && cached?.flows) {
      setDailyFlows(
        cached.flows.map((f) => ({
          date: new Date(f.date).toISOString().split("T")[0],
          intensity: f.intensity,
        })),
      );
    }

    if (needInsights && cached?.insights !== undefined) {
      setInsights(cached.insights);
      setLoadingInsights(false);
    }

    // Skip background fetch only if all data is cached and fresher than 1 minute
    if (hasAllCached && !shouldRevalidateCache(cached)) {
      return;
    }

    let isMounted = true;
    if (!hasCachedPeriods) {
      setLoadingPeriods(true);
    }

    const loadOrRevalidateInParallel = async () => {
      try {
        if (!userId) return;
        const fetched = await fetchAllUserDataInParallel(userId, {
          includePeriods: needPeriods,
          includeFlows: needFlows,
          includeInsights: needInsights,
          includePreferences: true,
        });
        if (!isMounted) return;

        if (fetched.unauthorized) {
          redirectToLoginOnExpiredSession(router);
          return;
        }

        if (fetched.periods) {
          setPeriods(
            fetched.periods.map((p) => ({
              ...p,
              startDate: parseCalendarDate(p.startDate),
              endDate: p.endDate ? parseCalendarDate(p.endDate) : undefined,
              dailyFlows: [],
            })),
          );
        }
        if (fetched.flows) {
          setDailyFlows(
            fetched.flows.map((f) => ({
              date: new Date(f.date).toISOString().split("T")[0],
              intensity: f.intensity,
            })),
          );
        }
        if (fetched.insights !== undefined) {
          setInsights(fetched.insights);
        }
      } catch {
        if (!hasAllCached) {
          toast.error("Failed to load cycle data");
        }
      } finally {
        if (isMounted) {
          setLoadingPeriods(false);
          setLoadingInsights(false);
        }
      }
    };

    void loadOrRevalidateInParallel();
    return () => {
      isMounted = false;
    };
  }, [initialFlows, initialInsights, initialPeriods, router, userId]);

  // Sort periods by actual start date (most recent first) for display
  const sortedPeriods = React.useMemo(() => {
    return [...periods].sort(
      (a, b) => b.startDate.getTime() - a.startDate.getTime(),
    );
  }, [periods]);

  useEffect(() => {
    if (skipInitialInsightsFetch.current) {
      skipInitialInsightsFetch.current = false;
      return;
    }
    if (!userId) return;

    let isMounted = true;
    const refreshInsights = async () => {
      try {
        const res = await fetch("/api/insights", { cache: "no-store" });
        if (res.status === 401) {
          redirectToLoginOnExpiredSession(router);
          return;
        }
        if (res.ok) {
          const data = await res.json();
          if (isMounted) {
            setInsights(data);
            setCachedCycleData(userId, { insights: data });
          }
        }
      } catch {
        // Keep existing cached insights on transient fetch errors
      } finally {
        if (isMounted) setLoadingInsights(false);
      }
    };

    void refreshInsights();
    return () => {
      isMounted = false;
    };
  }, [periods.length, router, userId]);

  const startDate = dateRange?.from ? formatDate(dateRange.from) : "Start date";
  const endDate = dateRange?.to ? formatDate(dateRange.to) : "End date";

  const periodLength =
    dateRange.from && dateRange.to
      ? Math.round(
          (dateRange.to.getTime() - dateRange.from.getTime()) /
            (1000 * 60 * 60 * 24),
        ) + 1
      : null;

  const modifiers = React.useMemo(() => {
    const from = dateRange.from;
    const to = dateRange.to;

    if (!from || !to) {
      return {
        range_start: from,
        range_end: to,
        range_middle: undefined,
      };
    }

    const middleFrom = new Date(from);
    middleFrom.setDate(middleFrom.getDate() + 1);

    const middleTo = new Date(to);
    middleTo.setDate(middleTo.getDate() - 1);

    return {
      range_start: from,
      range_end: to,
      range_middle:
        middleFrom <= middleTo ? { from: middleFrom, to: middleTo } : undefined,
    };
  }, [dateRange]);

  // Handle flow logging
  const saveFlow = React.useCallback(
    async (targetDate: Date, intensityValue: number, isAuto = false) => {
      setSavingFlow(true);
      flowDirtyRef.current = false;
      const dateStr = toLocalDateKey(targetDate);

      try {
        const response = await fetch("/api/flows", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ date: dateStr, intensity: intensityValue }),
        });

        if (response.status === 401) {
          redirectToLoginOnExpiredSession(router);
          return;
        }
        if (response.ok) {
          setDailyFlows((prev) => {
            const existingIndex = prev.findIndex((f) => f.date === dateStr);
            const next =
              existingIndex >= 0
                ? prev.map((item, idx) =>
                    idx === existingIndex
                      ? { date: dateStr, intensity: intensityValue }
                      : item,
                  )
                : [...prev, { date: dateStr, intensity: intensityValue }];
            if (userId) {
              setCachedCycleData(userId, {
                flows: next.map((f) => ({
                  id: `${userId}-${f.date}`,
                  userId,
                  date: new Date(f.date).toISOString(),
                  intensity: f.intensity,
                })),
              });
            }
            return next;
          });
          toast.success(isAuto ? "Flow auto-saved" : "Flow saved successfully");
        triggerFeedback("success");
        } else {
          const errData = await response.json().catch(() => null);
          toast.error(errData?.error || "Failed to save flow");
        }
      } catch {
        toast.error("Something went wrong saving flow");
      } finally {
        setSavingFlow(false);
      }
    },
    [router, userId],
  );

  const handleLogFlow = async () => {
    if (!flowDate) return;
    if (flowAutosaveTimerRef.current) {
      clearTimeout(flowAutosaveTimerRef.current);
    }
    await saveFlow(flowDate, flow, false);
  };

  // Handle period tracking
  const resetPeriodForm = React.useCallback(() => {
    periodDirtyRef.current = false;
    setDateRange({ from: undefined, to: undefined });
    setHasEnded(false);
  }, []);

  const savePeriod = React.useCallback(
    async (fromDate: Date, toDate?: Date, isAuto = false) => {
      setSavingPeriod(true);
      periodDirtyRef.current = false;
      try {
        const response = await fetch("/api/periods", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            startDate: toLocalDateKey(fromDate),
            endDate: toDate ? toLocalDateKey(toDate) : null,
          }),
        });

        if (response.status === 401) {
          redirectToLoginOnExpiredSession(router);
          return;
        }
        if (response.ok) {
          const newPeriod = await response.json();
          setPeriods((prev) => {
            const periodFlows = dailyFlows.filter((f) => {
              const d = new Date(f.date);
              const isAfterStart = d >= fromDate;
              const isBeforeEnd = toDate ? d <= toDate : true;
              return isAfterStart && isBeforeEnd;
            });
            const entry = {
              id: newPeriod.id,
              startDate: parseCalendarDate(newPeriod.startDate),
              endDate: newPeriod.endDate
                ? parseCalendarDate(newPeriod.endDate)
                : undefined,
              dailyFlows: periodFlows,
            };
            const idx = prev.findIndex((p) => p.id === newPeriod.id);
            const next =
              idx >= 0
                ? prev.map((item, i) => (i === idx ? entry : item))
                : [...prev, entry];
            if (userId) {
              setCachedCycleData(userId, {
                periods: next.map((p) => ({
                  id: p.id,
                  userId,
                  startDate: toLocalDateKey(p.startDate),
                  endDate: p.endDate ? toLocalDateKey(p.endDate) : null,
                })),
              });
            }
            return next;
          });
          resetPeriodForm();
          toast.success(
            isAuto ? "Period auto-saved" : "Period saved successfully",
          );
          triggerFeedback("success");
          if (userId) {
            void fetchAllUserDataInParallel(userId, {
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
        } else {
          const errData = await response.json().catch(() => null);
          toast.error(errData?.error || "Failed to save period");
        }
      } catch {
        toast.error("Something went wrong saving period");
      } finally {
        setSavingPeriod(false);
      }
    },
    [dailyFlows, resetPeriodForm, router, userId],
  );

  const handleSavePeriod = async () => {
    if (!dateRange.from) return;
    if (periodAutosaveTimerRef.current) {
      clearTimeout(periodAutosaveTimerRef.current);
    }
    await savePeriod(dateRange.from, dateRange.to, false);
  };

  const deletePeriod = async (id: string) => {
    try {
      const response = await fetch(`/api/periods/${id}`, {
        method: "DELETE",
      });

      if (response.status === 401) {
        redirectToLoginOnExpiredSession(router);
        return;
      }
      if (response.ok) {
        const newPeriods = periods.filter((p) => p.id !== id);
        setPeriods(newPeriods);
        if (userId) {
          setCachedCycleData(userId, {
            periods: newPeriods.map((p) => ({
              id: p.id,
              userId,
              startDate: toLocalDateKey(p.startDate),
              endDate: p.endDate ? toLocalDateKey(p.endDate) : null,
            })),
          });
        }
        toast.success("Period deleted");
        triggerFeedback("delete");
        if (userId) {
          void fetchAllUserDataInParallel(userId, {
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
      } else {
        const errData = await response.json().catch(() => null);
        toast.error(errData?.error || "Failed to delete period");
      }
    } catch {
      toast.error("Something went wrong");
    } finally {
      setSavingPeriod(false);
      setDeletePeriodId(null);
    }
  };

  const deleteFlow = async (dateStr: string) => {
    try {
      const response = await fetch("/api/flows", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date: dateStr }),
      });

      if (response.status === 401) {
        redirectToLoginOnExpiredSession(router);
        return;
      }
      if (response.ok) {
        setDailyFlows((prev) => {
          const next = prev.filter((f) => f.date !== dateStr);
          if (userId) {
            setCachedCycleData(userId, {
              flows: next.map((f) => ({
                id: `${userId}-${f.date}`,
                userId,
                date: new Date(f.date).toISOString(),
                intensity: f.intensity,
              })),
            });
          }
          return next;
        });
        setSelectedDate(null);
        toast.success("Flow data deleted");
        triggerFeedback("delete");
      } else {
        const errData = await response.json().catch(() => null);
        toast.error(errData?.error || "Failed to delete flow");
      }
    } catch {
      toast.error("Something went wrong");
    } finally {
      setDeleteFlowDate(null);
    }
  };

  function calculateNextPeriodDays() {
    if (!insights?.nextPeriodDate) return null;
    const todayMidnight = new Date();
    todayMidnight.setHours(0, 0, 0, 0);
    const nextPeriod = parseCalendarDate(insights.nextPeriodDate);
    nextPeriod.setHours(0, 0, 0, 0);
    return Math.floor(
      (nextPeriod.getTime() - todayMidnight.getTime()) / (1000 * 60 * 60 * 24),
    );
  }

  // Get current flow for selected date
  const currentFlowForDate = React.useMemo(() => {
    if (!flowDate) return null;
    const dateStr = toLocalDateKey(flowDate);
    return dailyFlows.find((f) => f.date === dateStr);
  }, [flowDate, dailyFlows]);

  // Update flow slider when date changes
  useEffect(() => {
    flowDirtyRef.current = false;
    if (currentFlowForDate) {
      setFlow(currentFlowForDate.intensity);
    } else {
      setFlow(1);
    }
  }, [currentFlowForDate]);

  // 5-second debounced autosave for flow changes (shows 3s countdown after 2s)
  useEffect(() => {
    if (!flowDirtyRef.current || !flowDate || savingFlow) {
      setFlowAutosaveCountdown(null);
      return;
    }

    if (flowAutosaveTimerRef.current) {
      clearTimeout(flowAutosaveTimerRef.current);
    }

    setFlowAutosaveCountdown(null);
    const t2 = setTimeout(() => setFlowAutosaveCountdown(3), 2000);
    const t3 = setTimeout(() => setFlowAutosaveCountdown(2), 3000);
    const t4 = setTimeout(() => setFlowAutosaveCountdown(1), 4000);

    flowAutosaveTimerRef.current = setTimeout(() => {
      setFlowAutosaveCountdown(null);
      saveFlow(flowDate, flow, true);
    }, 5000);

    return () => {
      clearTimeout(t2);
      clearTimeout(t3);
      clearTimeout(t4);
      if (flowAutosaveTimerRef.current) {
        clearTimeout(flowAutosaveTimerRef.current);
      }
      setFlowAutosaveCountdown(null);
    };
  }, [flow, flowDate, savingFlow, saveFlow]);

  // 5-second debounced autosave for period selection (shows 3s countdown after 2s)
  useEffect(() => {
    if (!periodDirtyRef.current || !dateRange.from || savingPeriod) {
      setPeriodAutosaveCountdown(null);
      return;
    }
    if (hasEnded && (!dateRange.to || dateRange.to < dateRange.from)) {
      setPeriodAutosaveCountdown(null);
      return;
    }

    if (periodAutosaveTimerRef.current) {
      clearTimeout(periodAutosaveTimerRef.current);
    }

    setPeriodAutosaveCountdown(null);
    const t2 = setTimeout(() => setPeriodAutosaveCountdown(3), 2000);
    const t3 = setTimeout(() => setPeriodAutosaveCountdown(2), 3000);
    const t4 = setTimeout(() => setPeriodAutosaveCountdown(1), 4000);

    const from = dateRange.from;
    const to = dateRange.to;
    periodAutosaveTimerRef.current = setTimeout(() => {
      setPeriodAutosaveCountdown(null);
      savePeriod(from, to, true);
    }, 5000);

    return () => {
      clearTimeout(t2);
      clearTimeout(t3);
      clearTimeout(t4);
      if (periodAutosaveTimerRef.current) {
        clearTimeout(periodAutosaveTimerRef.current);
      }
      setPeriodAutosaveCountdown(null);
    };
  }, [dateRange, hasEnded, savingPeriod, savePeriod]);

  // Precomputed maps and memoized calendar props for O(1) day-cell lookups
  const flowByDateMap = React.useMemo(() => {
    const map = new Map<string, DailyFlow>();
    for (const f of dailyFlows) {
      map.set(f.date, f);
    }
    return map;
  }, [dailyFlows]);

  const { periodDayMap, periodDateList } = React.useMemo(() => {
    const dayMap = new Map<string, number>();
    const dates: Date[] = [];

    for (const period of periods) {
      const start = new Date(period.startDate);
      start.setHours(0, 0, 0, 0);
      const end = period.endDate ? new Date(period.endDate) : new Date(start);
      end.setHours(0, 0, 0, 0);

      let dayNum = 1;
      for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
        const key = toLocalDateKey(d);
        if (!dayMap.has(key)) {
          dayMap.set(key, dayNum);
        }
        dates.push(new Date(d));
        dayNum += 1;
      }
    }

    return { periodDayMap: dayMap, periodDateList: dates };
  }, [periods]);

  const historyModifiers = React.useMemo(
    () => ({
      period: periodDateList,
      predicted: insights?.nextPeriodDate
        ? [parseCalendarDate(insights.nextPeriodDate)]
        : [],
    }),
    [insights?.nextPeriodDate, periodDateList],
  );

  const historyCalendarComponents = React.useMemo(
    () => ({ Day: HistoryCalendarDay }),
    [],
  );

  const handleHistoryDayTap = React.useCallback(
    (dateStr: string, hasFlow: boolean, isPeriodDay: boolean) => {
      if (!hasFlow && !isPeriodDay) {
        setSelectedDate(null);
        return;
      }

      const tracker = tapTrackerRef.current;
      if (tracker.dateStr !== dateStr) {
        tracker.dateStr = dateStr;
        tracker.count = 0;
      }
      tracker.count += 1;

      if (tracker.timer) {
        clearTimeout(tracker.timer);
      }

      if (tracker.count >= 2 && hasFlow) {
        tracker.count = 0;
        setDeleteFlowDate(dateStr);
        return;
      }

      tracker.timer = setTimeout(() => {
        if (tracker.count === 1) {
          setSelectedDate((prev) => (prev === dateStr ? null : dateStr));
        }
        tracker.count = 0;
      }, 300);
    },
    [],
  );

  const historyDayContextValue = React.useMemo<HistoryDayContextValue>(
    () => ({
      flowByDateMap,
      periodDayMap,
      selectedDate,
      onDayTap: handleHistoryDayTap,
      onDeleteFlow: setDeleteFlowDate,
    }),
    [flowByDateMap, handleHistoryDayTap, periodDayMap, selectedDate],
  );

  return (
    <div className="min-h-screen animate-in fade-in duration-300">
      <div className="flex w-full max-w-5xl mx-auto flex-col gap-2 p-4 md:p-8">
        {/* Header */}
        <div className="relative overflow-hidden rounded-2xl bg-primary p-8 text-white">
          <div className="relative z-10">
            <div className="flex flex-col items-start justify-between gap-4 md:flex-row md:items-center">
              <div>
                <div className="mb-2 text-2xl md:text-3xl font-semibold">
                  <span className="items-center gap-2">
                    {greeting ? `${greeting}!` : "Welcome!"}
                  </span>
                </div>
                <p className="opacity-70 text-sm flex items-center gap-1">
                  {activePeriod ? (
                    <span>You are on day {activePeriodDay} of your period</span>
                  ) : insights ? (
                    <span>
                      {(() => {
                        const days = calculateNextPeriodDays();
                        if (days === null) return "--";
                        if (days < 1) return "Your next period may start soon";
                        if (days === 1) return "Your next period is in 1 day";
                        return `Your next period is in ${days} days`;
                      })()}
                    </span>
                  ) : (
                    "Track more cycles to unlock personalized insights"
                  )}
                </p>
              </div>

              <div className="text-left md:text-right">
                {insights ? (
                  <Button
                    onClick={() => router.push("/insights")}
                    className="bg-white/20 hover:bg-white/30 text-white font-medium h-10 flex items-center gap-2"
                  >
                    View Insights
                    <ChevronRightIcon className=" hidden md:block h-4 w-4" />
                  </Button>
                ) : (
                  <Button
                    className="bg-white/20 text-white font-medium h-10 flex items-center gap-2 disabled:bg-gray-300/30 disabled:text-gray-200 disabled:border disabled:border-white/20 disabled:opacity-100 disabled:cursor-not-allowed"
                    disabled
                  >
                    Yet to Unlock
                  </Button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Main Tabs */}
        <Tabs defaultValue="periods" className="w-full">
          <TabsList className="w-full bg-white/80 backdrop-blur-sm">
            <TabsTrigger
              value="periods"
              className="text-gray-primary data-[state=active]:text-primary rounded-2xl"
            >
              Track Period
            </TabsTrigger>
            <TabsTrigger
              value="flow"
              className="text-gray-primary data-[state=active]:text-primary rounded-2xl"
            >
              Monitor Flow
            </TabsTrigger>
          </TabsList>

          <Card className="bg-white/80 backdrop-blur-sm border-pink-100">
            <TabsContents>
              <TabsContent value="flow">
                <CardContent>
                  <div className="space-y-8">
                    <div className="space-y-4">
                      <div className="text-center py-2">
                        <p className="text-sm pt-2 text-muted-foreground">
                          {flowDate
                            ? `Logging flow for ${formatDate(flowDate)}`
                            : "Select a date to log flow"}
                        </p>
                      </div>

                      <div className="space-y-2">
                        <Popover
                          open={openFlowDate}
                          onOpenChange={setOpenFlowDate}
                        >
                          <PopoverTrigger asChild>
                            <Button
                              variant="outline"
                              id="flow-date"
                              className="w-full justify-between font-normal h-12 bg-white hover:bg-pink-50/50 border-2 hover:border-pink-300"
                            >
                              <span className="text-sm">
                                {flowDate
                                  ? formatDate(flowDate)
                                  : "Select Date"}
                              </span>
                              <ChevronDown className="ml-2 h-4 w-4 shrink-0 text-pink-500" />
                            </Button>
                          </PopoverTrigger>
                          <PopoverContent
                            className="w-auto overflow-hidden p-0"
                            align="start"
                          >
                            <Calendar
                              mode="single"
                              selected={flowDate}
                              defaultMonth={flowDate ?? today}
                              captionLayout="dropdown"
                              className="border-0 w-[16rem]"
                              disabled={(date) => {
                                const d = new Date(date);
                                d.setHours(0, 0, 0, 0);
                                return d > today;
                              }}
                              onSelect={(date) => {
                                if (date) {
                                  const d = new Date(date);
                                  d.setHours(0, 0, 0, 0);
                                  setFlowDate(d);
                                  setOpenFlowDate(false);
                                }
                              }}
                            />
                          </PopoverContent>
                        </Popover>
                      </div>

                      <div className="space-y-3">
                        <div className="bg-linear-to-r from-pink-50 to-purple-50 rounded-xl p-4 sm:p-6 border-2 border-pink-100 space-y-4">
                          <WakeSlider
                            value={flow}
                            min={0}
                            max={3}
                            step={1}
                            bars={22}
                            autoBars
                            height={60}
                            restHeight={20}
                            gap={4}
                            fillColor={
                              FLOW_STATES[flow]?.sliderFill ?? "#FBBBCE"
                            }
                            trackColor={
                              FLOW_STATES[flow]?.sliderTrack ?? "#ffffff"
                            }
                            crestColor={
                              FLOW_STATES[flow]?.sliderCrest ?? "#f472b6"
                            }
                            ariaLabel="Flow intensity"
                            onChange={(v) => {
                              flowDirtyRef.current = true;
                              setFlow(v);
                            }}
                          />
                          <JellyRadio
                            fullWidth
                            size="md"
                            gap={6}
                            radius={12}
                            swell={0.12}
                            barge={4}
                            shrink={0.04}
                            ariaLabel="Flow intensity presets"
                            className="jelly-radio--mobile-sm"
                            value={String(flow)}
                            onChange={(v) => {
                              flowDirtyRef.current = true;
                              setFlow(Number(v));
                            }}
                            items={FLOW_STATES.map((f) => ({
                              value: String(f.value),
                              label:
                                "mobileLabel" in f && f.mobileLabel ? (
                                  <>
                                    <span className="md:hidden">
                                      {f.mobileLabel}
                                    </span>
                                    <span className="hidden md:inline">
                                      {f.label}
                                    </span>
                                  </>
                                ) : (
                                  f.label
                                ),
                              chipColor:
                                f.value === 0 ? "#ffffff" : f.color,
                              activeColor:
                                f.value === 0 ? "#2f4f4f" : f.color,
                              textColor: f.textColor,
                              activeTextColor:
                                f.value === 0 ? "#ffffff" : f.textColor,
                              borderColor: "#e5e7eb",
                              activeBorderColor:
                                f.value === 0 ? "#2f4f4f" : "#f472b6",
                            }))}
                          />
                        </div>
                      </div>

                      <Button
                        onClick={() => {
                          triggerFeedback("tap");
                          handleLogFlow();
                        }}
                        disabled={!flowDate || savingFlow}
                        className="w-full h-12 bg-primary text-white cursor-pointer disabled:bg-slate-200 disabled:text-slate-500 disabled:opacity-100 disabled:cursor-not-allowed"
                      >
                        {savingFlow ? (
                          <span className="flex items-center gap-2">
                            <span className="animate-spin h-4 w-4 border-2 border-white border-t-transparent rounded-full" />
                            Saving...
                          </span>
                        ) : (
                          "Save Flow"
                        )}
                      </Button>
                      <p className="min-h-4 text-center text-xs text-primary/75">
                        {flowAutosaveCountdown !== null
                          ? `Auto-saving in ${flowAutosaveCountdown}s...`
                          : ""}
                      </p>
                    </div>
                  </div>
                </CardContent>
              </TabsContent>

              <TabsContent value="periods">
                <CardContent>
                  <div className="space-y-6">
                    <div className="space-y-4">
                      <div className="space-y-3 mt-6">
                        <div className="space-y-2">
                          <Popover open={openStart} onOpenChange={setOpenStart}>
                            <PopoverTrigger asChild>
                              <Button
                                variant="outline"
                                id="start-date"
                                className="w-full justify-between font-normal h-12 bg-white hover:bg-pink-50/50 border-2 hover:border-pink-300"
                              >
                                <span className="text-sm">{startDate}</span>
                                <ChevronDown className="ml-2 h-4 w-4 shrink-0 text-pink-500" />
                              </Button>
                            </PopoverTrigger>
                            <PopoverContent
                              className="w-auto overflow-hidden p-0"
                              align="start"
                            >
                              <Calendar
                                mode="single"
                                selected={dateRange.from}
                                defaultMonth={dateRange.from ?? today}
                                captionLayout="dropdown"
                                className="border-0 w-[16rem]"
                                modifiers={modifiers}
                                disabled={(date) => {
                                  const d = new Date(date);
                                  d.setHours(0, 0, 0, 0);
                                  return d > today;
                                }}
                                onSelect={(date) => {
                                  if (!date) {
                                    periodDirtyRef.current = false;
                                    setDateRange({
                                      from: undefined,
                                      to: undefined,
                                    });
                                    return;
                                  }
                                  const d = new Date(date);
                                  d.setHours(0, 0, 0, 0);
                                  periodDirtyRef.current = true;
                                  setDateRange({
                                    from: d,
                                    to: hasEnded ? dateRange.to : undefined,
                                  });
                                  setOpenStart(false);
                                }}
                              />
                            </PopoverContent>
                          </Popover>
                        </div>

                        {hasEnded && (
                          <div className="space-y-2">
                            <Popover open={openEnd} onOpenChange={setOpenEnd}>
                              <PopoverTrigger asChild>
                                <Button
                                  variant="outline"
                                  id="end-date"
                                  className="w-full justify-between font-normal h-12 bg-white hover:bg-pink-50/50 border-2 hover:border-pink-300 disabled:bg-gray-100 disabled:text-gray-400 disabled:border-gray-200 disabled:opacity-100"
                                  disabled={!hasEnded || !dateRange.from}
                                >
                                  <span className="text-sm">{endDate}</span>
                                  <ChevronDown className="ml-2 h-4 w-4 shrink-0 text-pink-500" />
                                </Button>
                              </PopoverTrigger>
                              <PopoverContent
                                className="w-auto overflow-hidden p-0"
                                align="start"
                              >
                                <Calendar
                                  mode="single"
                                  selected={dateRange.to}
                                  defaultMonth={
                                    dateRange.to ?? dateRange.from ?? today
                                  }
                                  captionLayout="dropdown"
                                  className="border-0 w-[16rem]"
                                  modifiers={modifiers}
                                  disabled={(date) => {
                                    const d = new Date(date);
                                    d.setHours(0, 0, 0, 0);
                                    const isBeforeStart = dateRange.from
                                      ? d < dateRange.from
                                      : false;
                                    const isInFuture = d > today;
                                    return isBeforeStart || isInFuture;
                                  }}
                                  onSelect={(date) => {
                                    triggerFeedback("tap");
                                    periodDirtyRef.current = true;
                                    setDateRange((prev) => {
                                      if (!date) {
                                        return {
                                          from: prev.from,
                                          to: undefined,
                                        };
                                      }
                                      const d = new Date(date);
                                      d.setHours(0, 0, 0, 0);
                                      return { from: prev.from, to: d };
                                    });
                                    if (date) setOpenEnd(false);
                                  }}
                                />
                              </PopoverContent>
                            </Popover>
                          </div>
                        )}

                        <div className="flex items-center gap-3 p-4 mt-4 bg-pink-50 rounded-lg border border-pink-200">
                          <Checkbox
                            id="period-ongoing"
                            checked={!hasEnded}
                            onCheckedChange={(checked) => {
                              triggerFeedback("tap");
                              const stillOngoing = checked === true;
                              periodDirtyRef.current = true;
                              setHasEnded(!stillOngoing);
                              if (stillOngoing) {
                                setDateRange((prev) => ({
                                  from: prev.from,
                                  to: undefined,
                                }));
                              }
                            }}
                            className="border-pink-400 data-[state=checked]:bg-primary"
                          />

                          <Label
                            htmlFor="period-ongoing"
                            className="text-sm font-medium cursor-pointer"
                          >
                            My period is still ongoing
                          </Label>
                        </div>
                      </div>

                      {periodLength && dateRange.from && dateRange.to && (
                        <div className="p-3 bg-purple-50 rounded-lg border border-purple-200">
                          <p className="text-sm text-purple-700">
                            {periodLength < 1 ? (
                              <span className="text-red-600">
                                {" "}
                                End date cannot be before start date
                              </span>
                            ) : (
                              <>
                                <span className="font-semibold">Duration:</span>{" "}
                                {periodLength} day{periodLength > 1 ? "s" : ""}
                              </>
                            )}
                          </p>
                        </div>
                      )}

                      <Button
                        onClick={handleSavePeriod}
                        disabled={!dateRange.from || savingPeriod}
                        className="w-full h-12 bg-primary text-white mb-2 cursor-pointer disabled:bg-slate-200 disabled:text-slate-500 disabled:opacity-100 disabled:cursor-not-allowed"
                      >
                        {savingPeriod ? (
                          <span className="flex items-center gap-2">
                            <span className="animate-spin h-4 w-4 border-2 border-white border-t-transparent rounded-full" />
                            Saving...
                          </span>
                        ) : (
                          "Save Period"
                        )}
                      </Button>
                      <p className="min-h-4 text-center text-xs text-primary/75 mb-2">
                        {periodAutosaveCountdown !== null
                          ? `Auto-saving in ${periodAutosaveCountdown}s...`
                          : ""}
                      </p>
                    </div>
                  </div>
                </CardContent>
              </TabsContent>
            </TabsContents>
          </Card>
        </Tabs>

        {/* History Calendar */}
        <Card className="bg-white/80 backdrop-blur-sm border-pink-100">
          <CardHeader>
            <CardTitle className="flex items-center justify-center gap-2">
              <Activity className="h-5 w-5 text-pink-500" />
              Cycle History
            </CardTitle>
          </CardHeader>
          <CardContent>
            {periods.length === 0 && dailyFlows.length === 0 ? (
              <div className="text-center py-12">
                <div className="w-20 h-20 mx-auto mb-4 flex items-center justify-center">
                  <CalendarIcon className="h-16 w-16 text-pink-400" />
                </div>
                <p className="text-sm text-muted-foreground mb-2">
                  No tracking data yet
                </p>
                <p className="text-xs text-muted-foreground">
                  Start logging your periods and daily flow above!
                </p>
              </div>
            ) : (
              <div className="space-y-6">
                <HistoryDayContext.Provider value={historyDayContextValue}>
                  <Calendar
                    mode="single"
                    month={historyMonth}
                    onMonthChange={setHistoryMonth}
                    className="bg-linear-to-br from-white to-pink-50/30 w-full rounded-xl border-2 border-pink-100 p-4"
                    captionLayout="dropdown"
                    modifiers={historyModifiers}
                    components={historyCalendarComponents}
                  />
                </HistoryDayContext.Provider>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Period Records */}
        {periods.length > 0 && (
          <Card className="bg-white/80 backdrop-blur-sm border-pink-100 mb-24">
            <CardHeader>
              <CardTitle className="flex items-center justify-center gap-2">
                <TrendingUp className="h-5 w-5 text-pink-500" />
                Cycle Records
              </CardTitle>
            </CardHeader>
            <CardContent>
              {loadingPeriods ? (
                <div className="space-y-3 animate-pulse py-2" aria-label="Loading past periods">
                  {[0, 1, 2].map((i) => (
                    <div
                      key={i}
                      className="flex justify-between items-center p-4 rounded-xl border-2 border-pink-100 bg-pink-50/50"
                    >
                      <div className="space-y-2">
                        <div className="h-4 w-44 rounded bg-pink-200/60" />
                        <div className="h-3 w-24 rounded bg-pink-100/80" />
                      </div>
                      <div className="h-8 w-8 rounded-lg bg-pink-100/80" />
                    </div>
                  ))}
                </div>
              ) : (
                <div className="space-y-3 animate-in fade-in duration-300">
                  {sortedPeriods.map((period) => {
                    const start = new Date(period.startDate);
                    const end = period.endDate
                      ? new Date(period.endDate)
                      : start;
                    const length =
                      Math.round(
                        (end.getTime() - start.getTime()) /
                          (1000 * 60 * 60 * 24),
                      ) + 1;

                    return (
                      <div
                        key={period.id}
                        className="flex justify-between items-center p-4 bg-linear-to-r from-pink-50 to-purple-50 rounded-xl border-2 border-pink-100 hover:shadow-md transition-all group"
                      >
                        <div>
                          <p className="font-semibold text-sm text-gray-800 flex items-center gap-1.5">
                            <span>{formatDate(period.startDate)}</span>
                            <ArrowRight className="h-3 w-3 text-gray-500 shrink-0 self-center" />
                            <span>
                              {period.endDate
                                ? formatDate(period.endDate)
                                : "Ongoing"}
                            </span>
                          </p>
                          <p className="text-xs text-gray-600 mt-1">
                            Duration:{" "}
                            <span className="font-medium text-pink-600">
                              {length} day{length > 1 ? "s" : ""}
                            </span>
                          </p>
                        </div>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => setDeletePeriodId(period.id)}
                          className="transition-colors opacity-100"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        )}
      </div>

      {/* Flow Delete Confirmation Dialog */}
      <AlertDialog
        open={!!deleteFlowDate}
        onOpenChange={(open) => {
          if (!open) setDeleteFlowDate(null);
        }}
      >
        <AlertDialogContent className="max-w-sm rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Flow Data</AlertDialogTitle>
            <AlertDialogDescription>
              Delete flow log for{" "}
              <span className="font-semibold">
                {deleteFlowDate
                  ? new Date(deleteFlowDate + "T00:00:00").toLocaleDateString(
                      "en-GB",
                      { day: "2-digit", month: "short", year: "numeric" },
                    )
                  : ""}
              </span>
              ? This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-xl border border-gray-300 bg-white text-gray-800 hover:bg-gray-100">
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => deleteFlowDate && deleteFlow(deleteFlowDate)}
              className="rounded-xl bg-red-600 hover:bg-red-700 text-white"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Period Delete Confirmation Dialog */}
      <AlertDialog
        open={!!deletePeriodId}
        onOpenChange={(open) => {
          if (!open) setDeletePeriodId(null);
        }}
      >
        <AlertDialogContent className="max-w-sm rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Period</AlertDialogTitle>
            <AlertDialogDescription>
              Delete this period record? This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-xl border border-gray-300 bg-white text-gray-800 hover:bg-gray-100">
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => deletePeriodId && deletePeriod(deletePeriodId)}
              className="rounded-xl bg-red-600 hover:bg-red-700 text-white"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
