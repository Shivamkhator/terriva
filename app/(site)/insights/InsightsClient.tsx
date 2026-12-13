"use client";
import AnimatedCircularProgressBar from "@/components/CircularProgressBar";
import dynamic from "next/dynamic";
import { motion } from "framer-motion";
import { Session } from "next-auth";
import { useEffect, useState, useMemo, useRef } from "react";
import { useRouter } from "next/navigation";
import {
  ChevronRightIcon,
  Brain,
  RotateCcw,
  AlertCircle,
  Activity,
  Droplets,
  TrendingUp,
  Lock,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { InfoTooltip } from "@/components/ui/info-tooltip";
import {
  Tabs,
  TabsContent,
  TabsContents,
  TabsList,
  TabsTrigger,
} from "@/components/animate-ui/components/radix/tabs";
import { triggerFeedback } from "@/lib/feedback";
import {
  getLastPeriod,
  getAveragePeriodLength,
  getAverageCycleLength,
  getNextPeriodDate,
  getDaysUntilNextPeriod,
} from "@/lib/cycleInsights";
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

const LineChart = dynamic(() => import("@/components/LineChart"), {
  ssr: false,
  loading: () => (
    <div className="flex items-center justify-center h-[230px] w-full">
      <video src="/Loader.webm" className="w-16 h-16" autoPlay loop muted />
    </div>
  ),
});

const FlowChart = dynamic(() => import("@/components/FlowChart"), {
  ssr: false,
  loading: () => (
    <div className="flex flex-1 items-center justify-center min-h-[260px] w-full">
      <video src="/Loader.webm" className="w-16 h-16" autoPlay loop muted />
    </div>
  ),
});

const ReactMarkdown = dynamic(() => import("react-markdown"), {
  ssr: false,
});

type CycleClientProps = {
  user: Session["user"];
  initialTab?: "insights" | "clarity";
  initialPeriods?: SerializedPeriod[];
  initialFlows?: SerializedFlow[];
  initialInsights?: SerializedCycleInsight;
  initialDefaults?: {
    defaultCycleLength: number;
    defaultPeriodLength: number;
  };
};

type ChatMessage = {
  role: "user" | "assistant";
  content: string;
  time?: string;
};

const MAX_QUESTIONS = 5;

const PHASE_SUGGESTIONS = {
  menstrual: [
    "Low energy days — rest and hydration can help 🌸",
    "It’s okay to slow down today. Be kind to your body 💗",
    "Gentle movement and warmth may feel comforting today.",
    "You may feel more tired today — listening to your body helps.",
    "Rest, fluids, and light meals can support you today.",
  ],
  follicular: [
    "Your energy may be rising — a good time to start new things ✨",
    "You might feel clearer and more motivated today.",
    "This phase often brings fresh energy and focus.",
    "A great time to plan, learn, or try something new 🌱",
    "You may feel lighter and more optimistic today.",
  ],
  ovulation: [
    "You may feel more confident and social today 🌼",
    "Your body is at a natural peak of energy right now.",
    "Good day for communication and connection 💬",
    "You might feel stronger and more expressive today.",
    "Energy and mood often feel balanced in this phase.",
  ],
  luteal: [
    "Slowing down a bit may feel good today 💛",
    "Self-care and rest can be especially helpful now.",
    "You might feel more sensitive — that’s completely normal.",
    "Focus on comfort and simple routines today.",
    "Listening to your needs is important in this phase.",
  ],
};

function getDailySuggestionCached(phase: keyof typeof PHASE_SUGGESTIONS) {
  const todayStr = new Date().toISOString().split("T")[0];
  const key = `daily-suggestion-${todayStr}-${phase}`;

  const cached = localStorage.getItem(key);
  if (cached) return cached;

  const suggestions = PHASE_SUGGESTIONS[phase];
  const selected = suggestions[Math.floor(Math.random() * suggestions.length)];

  localStorage.setItem(key, selected);
  return selected;
}

function getCycleLengths(periodsList: Array<{ startDate: Date }>): number[] {
  if (periodsList.length < 2) return [];

  const sorted = [...periodsList].sort(
    (a, b) => a.startDate.getTime() - b.startDate.getTime(),
  );

  const lengths: number[] = [];
  for (let i = 1; i < sorted.length; i++) {
    const prev = sorted[i - 1].startDate;
    const curr = sorted[i].startDate;
    lengths.push(
      Math.round((curr.getTime() - prev.getTime()) / (1000 * 60 * 60 * 24)),
    );
  }
  return lengths;
}

function standardDeviation(values: number[]) {
  if (values.length === 0) return 0;
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const variance =
    values.reduce((a, b) => a + (b - mean) ** 2, 0) / values.length;
  return Math.sqrt(variance);
}

function cycleRegularityScore(cycleLengths: number[]) {
  if (cycleLengths.length < 3) {
    return {
      score: null,
      label: "More data required",
    };
  }

  const sd = standardDeviation(cycleLengths);
  const score = Math.max(0, Math.min(100, 100 - sd * 10));

  let label = "Irregular";
  if (sd <= 2) label = "Very Regular";
  else if (sd <= 4) label = "Regular";
  else if (sd <= 7) label = "Somewhat Irregular";

  return {
    score: Math.round(score),
    label,
    sd: Math.round(sd * 10) / 10,
  };
}

function formatDate(date?: Date) {
  if (!date) return "";
  return date.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function monthKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
}

function parseCalendarDate(value: string | Date): Date {
  if (value instanceof Date) return value;
  const match = /^(\d{4})-(\d{2})-(\d{2})T00:00:00(?:\.000)?Z$/.exec(value);
  if (match) {
    return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  }
  return new Date(value);
}

function daysBetween(start: Date, end: Date) {
  return (
    Math.floor((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1
  );
}

export default function InsightsClient({
  user,
  initialTab = "insights",
  initialPeriods,
  initialFlows,
  initialInsights,
  initialDefaults,
}: CycleClientProps) {
  const userId = user?.id;
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<"insights" | "clarity">(
    initialTab,
  );

  const [periods, setPeriods] = useState<
    Array<{ startDate: Date; endDate?: Date }>
  >(() =>
    initialPeriods
      ? initialPeriods.map((p) => ({
          ...p,
          startDate: parseCalendarDate(p.startDate),
          endDate: p.endDate ? parseCalendarDate(p.endDate) : undefined,
        }))
      : [],
  );
  const [dailyFlows, setDailyFlows] = useState<
    Array<{ date: string; intensity: number }>
  >(() =>
    initialFlows
      ? initialFlows.map((f) => ({
          date: new Date(f.date).toISOString().split("T")[0],
          intensity: f.intensity,
        }))
      : [],
  );

  const [insights, setInsights] = useState<SerializedCycleInsight>(
    initialInsights ?? null,
  );
  const [loadingInsights, setLoadingInsights] = useState<boolean>(
    initialInsights === undefined,
  );
  const [loadingPeriods, setLoadingPeriods] = useState<boolean>(
    initialPeriods === undefined,
  );
  const [loadingFlows, setLoadingFlows] = useState<boolean>(
    initialFlows === undefined,
  );
  const [activeFertilityInfo, setActiveFertilityInfo] = useState<
    "period" | "range" | "next" | "today" | null
  >(null);
  const [userDefaults, setUserDefaults] = useState<{
    defaultCycleLength: number;
    defaultPeriodLength: number;
  }>({
    defaultCycleLength: initialDefaults?.defaultCycleLength ?? 28,
    defaultPeriodLength: initialDefaults?.defaultPeriodLength ?? 5,
  });

  // Clarity chat state
  const [question, setQuestion] = useState("");
  const [asking, setAsking] = useState(false);
  const [conversationHistory, setConversationHistory] = useState<ChatMessage[]>(
    [],
  );
  const [questionCount, setQuestionCount] = useState(0);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (activeTab === "clarity") {
      bottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [conversationHistory, asking, activeTab]);

  const cycleStats = useMemo(() => {
    const avgPeriodLength =
      getAveragePeriodLength(periods) ?? userDefaults.defaultPeriodLength;
    const avgCycleLength =
      getAverageCycleLength(periods) ?? userDefaults.defaultCycleLength;

    const lastPeriod = getLastPeriod(periods);
    const nextPeriodDate = getNextPeriodDate(periods, avgCycleLength);
    const daysUntilNext = getDaysUntilNextPeriod(nextPeriodDate);

    return {
      avgPeriodLength,
      avgCycleLength,
      lastPeriod,
      nextPeriodDate,
      daysUntilNext,
    };
  }, [periods, userDefaults]);

  // Sync SSR props into the 10-minute browser cache
  useEffect(() => {
    if (!userId) return;
    if (
      initialPeriods !== undefined ||
      initialFlows !== undefined ||
      initialInsights !== undefined ||
      initialDefaults !== undefined
    ) {
      const existingPrefs = getCachedCycleData(userId)?.preferences;
      setCachedCycleData(userId, {
        ...(initialPeriods !== undefined ? { periods: initialPeriods } : {}),
        ...(initialFlows !== undefined ? { flows: initialFlows } : {}),
        ...(initialInsights !== undefined ? { insights: initialInsights } : {}),
        ...(initialDefaults !== undefined
          ? {
              preferences: {
                emailNotifications: existingPrefs?.emailNotifications ?? false,
                defaultCycleLength: initialDefaults.defaultCycleLength,
                defaultPeriodLength: initialDefaults.defaultPeriodLength,
              },
            }
          : {}),
      });
    }
  }, [initialDefaults, initialFlows, initialInsights, initialPeriods, userId]);

  useEffect(() => {
    const needPeriods = initialPeriods === undefined;
    const needFlows = initialFlows === undefined;
    const needDefaults = initialDefaults === undefined;
    const needInsights = initialInsights === undefined;
    if (!needPeriods && !needFlows && !needDefaults && !needInsights) {
      setLoadingPeriods(false);
      setLoadingFlows(false);
      setLoadingInsights(false);
      return;
    }

    const cached = getCachedCycleData(userId);
    const hasCachedPeriods = !needPeriods || cached?.periods !== undefined;
    const hasCachedFlows = !needFlows || cached?.flows !== undefined;
    const hasCachedDefaults = !needDefaults || cached?.preferences !== undefined;
    const hasCachedInsights = !needInsights || cached?.insights !== undefined;
    const hasAllCached =
      hasCachedPeriods &&
      hasCachedFlows &&
      hasCachedDefaults &&
      hasCachedInsights;

    if (needPeriods && cached?.periods) {
      setPeriods(
        cached.periods.map((p) => ({
          ...p,
          startDate: parseCalendarDate(p.startDate),
          endDate: p.endDate ? parseCalendarDate(p.endDate) : undefined,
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
      setLoadingFlows(false);
    }

    if (needDefaults && cached?.preferences) {
      setUserDefaults({
        defaultCycleLength: cached.preferences.defaultCycleLength ?? 28,
        defaultPeriodLength: cached.preferences.defaultPeriodLength ?? 5,
      });
    }

    if (needInsights && cached?.insights !== undefined) {
      setInsights(cached.insights);
      setLoadingInsights(false);
    }

    if (hasAllCached && !shouldRevalidateCache(cached)) {
      return;
    }

    let isMounted = true;
    const loadOrRevalidateInParallel = async () => {
      try {
        if (!userId) return;
        const fetched = await fetchAllUserDataInParallel(userId, {
          includePeriods: needPeriods,
          includeFlows: needFlows,
          includeInsights: needInsights,
          includePreferences: needDefaults,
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

        if (fetched.preferences) {
          setUserDefaults({
            defaultCycleLength: fetched.preferences.defaultCycleLength ?? 28,
            defaultPeriodLength: fetched.preferences.defaultPeriodLength ?? 5,
          });
        }

        if (fetched.insights !== undefined) {
          setInsights(fetched.insights);
        }
      } catch {
        if (isMounted && needInsights && !hasCachedInsights) {
          setInsights(null);
        }
      } finally {
        if (isMounted) {
          setLoadingPeriods(false);
          setLoadingFlows(false);
          setLoadingInsights(false);
        }
      }
    };

    void loadOrRevalidateInParallel();
    return () => {
      isMounted = false;
    };
  }, [initialDefaults, initialFlows, initialInsights, initialPeriods, router, userId]);

  const sortedPeriods = useMemo(() => {
    return [...periods].sort(
      (a, b) => a.startDate.getTime() - b.startDate.getTime(),
    );
  }, [periods]);

  const monthlyPeriodData = useMemo(() => {
    const map = new Map<string, number[]>();

    sortedPeriods.forEach((p) => {
      if (!p.endDate) return;

      const key = monthKey(p.startDate);
      const length = daysBetween(p.startDate, p.endDate);

      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(length);
    });

    return Array.from(map.entries()).map(([month, values]) => ({
      month,
      cycleDays: Math.round(values.reduce((a, b) => a + b, 0) / values.length),
    }));
  }, [sortedPeriods]);

  const monthlyFlowData = useMemo(() => {
    const map = new Map<
      string,
      { light: number; medium: number; heavy: number }
    >();

    dailyFlows.forEach((f) => {
      const key = f.date.slice(0, 7);

      if (!map.has(key)) {
        map.set(key, { light: 0, medium: 0, heavy: 0 });
      }

      const bucket = map.get(key)!;

      if (f.intensity === 1) bucket.light++;
      if (f.intensity === 2) bucket.medium++;
      if (f.intensity === 3) bucket.heavy++;
    });

    return Array.from(map.entries()).map(([month, counts]) => ({
      month,
      ...counts,
    }));
  }, [dailyFlows]);

  const hasCurrentMonthFlow = useMemo(() => {
    const now = new Date();
    const currentMonthKey = `${now.getFullYear()}-${String(
      now.getMonth() + 1,
    ).padStart(2, "0")}`;
    return monthlyFlowData.some(
      (m) =>
        m.month === currentMonthKey &&
        (m.light > 0 || m.medium > 0 || m.heavy > 0),
    );
  }, [monthlyFlowData]);

  const { currentDay, totalDays } = useMemo(() => {
    if (!cycleStats.lastPeriod) {
      return {
        currentDay: 1,
        totalDays: cycleStats.avgCycleLength ?? userDefaults.defaultCycleLength,
      };
    }

    const start = new Date(cycleStats.lastPeriod.startDate);
    start.setHours(0, 0, 0, 0);

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const day =
      Math.floor((today.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) +
      1;

    return {
      currentDay: day,
      totalDays: cycleStats.avgCycleLength ?? userDefaults.defaultCycleLength,
    };
  }, [cycleStats, userDefaults]);

  function getCyclePhase(
    day: number,
    periodLength: number,
    cycleLength: number,
  ) {
    if (day <= periodLength) return "menstrual";

    const ovulationDay = cycleLength - 14;

    if (day < ovulationDay - 4) return "follicular";
    if (day >= ovulationDay - 4 && day <= ovulationDay + 1) return "ovulation";
    return "luteal";
  }

  function isFertileToday(day: number, cycleLength: number) {
    const ovulationDay = cycleLength - 14;
    const fertileStart = ovulationDay - 4;
    const fertileEnd = ovulationDay + 1;

    return day >= fertileStart && day <= fertileEnd;
  }

  const currentPhase = useMemo(() => {
    if (!insights) return "follicular";

    return getCyclePhase(
      currentDay,
      cycleStats.avgPeriodLength ?? userDefaults.defaultPeriodLength,
      cycleStats.avgCycleLength ?? userDefaults.defaultCycleLength,
    );
  }, [currentDay, cycleStats, insights, userDefaults]);

  const dailySuggestion = useMemo(() => {
    if (typeof window === "undefined") return "";
    return getDailySuggestionCached(currentPhase);
  }, [currentPhase]);

  const cycleRegularity = useMemo(() => {
    const lengths = getCycleLengths(periods);
    return cycleRegularityScore(lengths);
  }, [periods]);

  const isFertile = useMemo(() => {
    if (!cycleStats) return null;

    return isFertileToday(
      currentDay,
      cycleStats.avgCycleLength ?? userDefaults.defaultCycleLength,
    );
  }, [currentDay, cycleStats, userDefaults]);

  function getHealthWarnings({
    avgPeriodLength,
    avgCycleLength,
    dailyFlows: flows,
  }: {
    avgPeriodLength?: number;
    avgCycleLength?: number;
    dailyFlows: Array<{ date: string; intensity: number }>;
  }) {
    const warnings: string[] = [];

    if (avgPeriodLength && avgPeriodLength > 8) {
      warnings.push(
        "Periods seem longer than usual. Keep tracking to spot patterns.",
      );
    }

    if (avgPeriodLength && avgPeriodLength < 3) {
      warnings.push(
        "Periods seem shorter than average. Consider consulting a doctor.",
      );
    }

    if (avgCycleLength) {
      if (avgCycleLength < 21) {
        warnings.push("Cycle is shorter than typical (21–35d).");
      }
      if (avgCycleLength > 35) {
        warnings.push("Cycle is longer than typical (21–35d).");
      }
    }

    const heavyDays = flows.filter((f) => f.intensity === 3);
    if (heavyDays.length >= 3) {
      warnings.push("Several heavy flow days logged — rest and stay hydrated.");
    }

    return warnings;
  }

  const healthWarnings = useMemo(() => {
    if (!cycleStats) return [];

    return getHealthWarnings({
      avgPeriodLength:
        cycleStats.avgPeriodLength ?? userDefaults.defaultPeriodLength,
      avgCycleLength:
        cycleStats.avgCycleLength ?? userDefaults.defaultCycleLength,
      dailyFlows,
    });
  }, [cycleStats, dailyFlows, userDefaults]);

  // Visual fertility timeline positions (0..100%)
  const fertilityVisual = useMemo(() => {
    const DAY_MS = 1000 * 60 * 60 * 24;
    const cycle = Math.max(15, totalDays || 28);
    const ovDay = Math.max(1, cycle - 14);
    const fertileStartDay = Math.max(1, ovDay - 4);
    const fertileEndDay = Math.min(cycle, ovDay + 1);
    const lastPeriodDays = cycleStats.lastPeriod?.endDate
      ? Math.max(
          1,
          daysBetween(
            cycleStats.lastPeriod.startDate,
            cycleStats.lastPeriod.endDate,
          ),
        )
      : Math.max(
          1,
          cycleStats.avgPeriodLength ?? userDefaults.defaultPeriodLength,
        );
    const nextPeriodDays = Math.max(
      1,
      cycleStats.avgPeriodLength ?? userDefaults.defaultPeriodLength,
    );

    let nextStartOffsetDays = cycle;
    let todayPct = Math.max(
      0,
      Math.min(100, ((currentDay - 0.5) / cycle) * 100),
    );
    let rangeLabel: string | null = null;
    let periodLabel: string | null = null;
    let nextPeriodLabel: string | null = null;

    if (cycleStats.lastPeriod?.startDate) {
      const base = new Date(cycleStats.lastPeriod.startDate);
      base.setHours(0, 0, 0, 0);

      if (cycleStats.nextPeriodDate) {
        const nextStart = new Date(cycleStats.nextPeriodDate);
        nextStart.setHours(0, 0, 0, 0);
        nextStartOffsetDays = Math.max(
          cycle,
          Math.round((nextStart.getTime() - base.getTime()) / DAY_MS),
        );

        const nextEnd = new Date(nextStart);
        nextEnd.setDate(nextStart.getDate() + nextPeriodDays - 1);
        nextPeriodLabel = `${formatDate(nextStart)} – ${formatDate(nextEnd)}`;
      }

      const startDate = new Date(base);
      startDate.setDate(base.getDate() + fertileStartDay - 1);
      const endDate = new Date(base);
      endDate.setDate(base.getDate() + fertileEndDay - 1);
      rangeLabel = `${formatDate(startDate)} – ${formatDate(endDate)}`;

      const periodEnd = cycleStats.lastPeriod.endDate
        ? new Date(cycleStats.lastPeriod.endDate)
        : new Date(base);
      if (!cycleStats.lastPeriod.endDate) {
        periodEnd.setDate(base.getDate() + lastPeriodDays - 1);
      }
      periodEnd.setHours(0, 0, 0, 0);
      periodLabel = `${formatDate(base)} – ${formatDate(periodEnd)}`;

      const totalSpan = cycleStats.nextPeriodDate
        ? nextStartOffsetDays + nextPeriodDays
        : cycle;
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const todayDaysFromStart = Math.round(
        (today.getTime() - base.getTime()) / DAY_MS,
      );
      todayPct = Math.max(
        0,
        Math.min(100, ((todayDaysFromStart + 0.5) / totalSpan) * 100),
      );

      const startPct = Math.max(
        0,
        Math.min(100, ((fertileStartDay - 1) / totalSpan) * 100),
      );
      const endPct = Math.max(
        0,
        Math.min(100, (fertileEndDay / totalSpan) * 100),
      );
      const periodWidthPct = Math.max(
        3,
        Math.min(100, (lastPeriodDays / totalSpan) * 100),
      );
      const nextPeriodStartPct = (nextStartOffsetDays / totalSpan) * 100;
      const nextPeriodWidthPct = cycleStats.nextPeriodDate
        ? Math.max(3, 100 - nextPeriodStartPct)
        : 0;

      return {
        startPct,
        widthPct: Math.max(6, endPct - startPct),
        todayPct,
        periodWidthPct,
        nextPeriodStartPct,
        nextPeriodWidthPct,
        rangeLabel,
        periodLabel,
        nextPeriodLabel,
      };
    }

    const startPct = Math.max(
      0,
      Math.min(100, ((fertileStartDay - 1) / cycle) * 100),
    );
    const endPct = Math.max(0, Math.min(100, (fertileEndDay / cycle) * 100));
    const periodWidthPct = Math.max(
      3,
      Math.min(100, (lastPeriodDays / cycle) * 100),
    );

    return {
      startPct,
      widthPct: Math.max(6, endPct - startPct),
      todayPct,
      periodWidthPct,
      nextPeriodStartPct: 100,
      nextPeriodWidthPct: 0,
      rangeLabel,
      periodLabel,
      nextPeriodLabel,
    };
  }, [
    currentDay,
    totalDays,
    cycleStats.lastPeriod,
    cycleStats.nextPeriodDate,
    cycleStats.avgPeriodLength,
    userDefaults.defaultPeriodLength,
  ]);

  const handleAsk = async () => {
    if (!question.trim()) return;
    if (questionCount >= MAX_QUESTIONS) return;

    setAsking(true);
    const currentQuestion = question.trim();
    setQuestion("");
    try {
      const res = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: currentQuestion,
          conversationHistory,
        }),
      });

      if (res.status === 401) {
        redirectToLoginOnExpiredSession(router);
        return;
      }

      const data = await res.json();
      if (data.limitReached) {
        setConversationHistory((prev) => [
          ...prev,
          { role: "user", content: currentQuestion },
          {
            role: "assistant",
            content:
              "You've reached the maximum of 5 questions. Please start a new conversation.",
          },
        ]);
        return;
      }

      if (!res.ok || !data?.answer) {
        setConversationHistory((prev) => [
          ...prev,
          { role: "user", content: currentQuestion },
          {
            role: "assistant",
            content:
              data?.error ||
              "Sorry, I couldn't process your question. Please try again.",
          },
        ]);
        return;
      }

      const now = new Date().toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      });

      setConversationHistory((prev) => [
        ...prev,
        { role: "user", content: currentQuestion, time: now },
        { role: "assistant", content: data.answer, time: now },
      ]);
      setQuestionCount((prev) => prev + 1);
    } catch {
      setConversationHistory((prev) => [
        ...prev,
        { role: "user", content: currentQuestion },
        {
          role: "assistant",
          content: "Sorry, I couldn't process your question. Please try again.",
        },
      ]);
    } finally {
      setAsking(false);
    }
  };

  const handleResetChat = () => {
    setConversationHistory([]);
    setQuestionCount(0);
    setQuestion("");
  };

  return (
    <div className="min-h-screen animate-in fade-in duration-300">
      <div className="flex w-full max-w-5xl mx-auto flex-col gap-2 p-4 md:p-8 mb-24">
        {/* Header */}
        <div className="relative mb-2 overflow-hidden rounded-2xl bg-primary p-8 text-white">
          <div className="relative z-10">
            <div className="flex flex-col items-start justify-between gap-4 md:flex-row md:items-center">
              <div>
                <div className="mb-2 text-2xl md:text-3xl font-semibold">
                  {activeTab === "clarity"
                    ? "Your Assistant"
                    : "Knowing Yourself"}
                </div>
                <p className="opacity-70 text-sm">
                  {activeTab === "clarity"
                    ? "Ask anything about your cycle"
                    : "Track more cycles to sharpen predictions"}
                </p>
              </div>

              <div className="text-left md:text-right">
                <Button
                  onClick={() => router.push("/dashboard")}
                  className="bg-white/20 hover:bg-white/30 text-white font-medium h-10 flex items-center gap-2"
                >
                  Go to Dashboard
                  <ChevronRightIcon className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </div>
        </div>

        {/* Combined Tabs: Insights + Clarity */}
        <Tabs
          value={activeTab}
          onValueChange={(v) => {
            triggerFeedback("tap");
            setActiveTab(v === "clarity" ? "clarity" : "insights");
          }}
          className="w-full"
        >
          <TabsList className="w-full bg-white/80 backdrop-blur-sm">
            <TabsTrigger
              value="insights"
              className="text-gray-primary data-[state=active]:text-primary rounded-2xl flex items-center gap-1.5"
            >
              <Activity className="h-3 w-3" />
              Insights
            </TabsTrigger>
            <TabsTrigger
              value="clarity"
              className="text-gray-primary data-[state=active]:text-primary rounded-2xl flex items-center gap-1.5"
            >
              <Brain className="h-3 w-3" />
              Assistant
            </TabsTrigger>
          </TabsList>

          <TabsContents>
            {/* TAB 1: INSIGHTS */}
            <TabsContent value="insights">
              {loadingInsights || loadingPeriods || loadingFlows ? (
                <div
                  className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch animate-pulse"
                  aria-label="Loading cycle insights"
                >
                  <div className="bg-white/80 border border-pink-100 rounded-2xl p-4 md:p-6 lg:col-span-5 flex flex-col gap-4">
                    <div className="h-5 w-24 rounded bg-pink-100/80" />
                    <div className="mx-auto h-40 w-40 rounded-full bg-pink-100/60" />
                    <div className="h-16 rounded-xl bg-pink-50 border border-pink-100" />
                    <div className="grid grid-cols-2 gap-2">
                      {[0, 1, 2, 3].map((i) => (
                        <div
                          key={i}
                          className="h-16 rounded-xl bg-pink-50/70 border border-pink-100"
                        />
                      ))}
                    </div>
                    <div className="h-14 rounded-xl bg-pink-50/70 border border-pink-100" />
                  </div>
                  <div className="bg-white/80 border border-pink-100 rounded-2xl p-4 md:p-6 lg:col-span-7 flex flex-col gap-4">
                    <div className="h-5 w-32 rounded bg-pink-100/80" />
                    <div className="flex-1 min-h-[300px] rounded-xl bg-pink-50/50 border border-pink-100" />
                  </div>
                  <div className="bg-white/80 border border-pink-100 rounded-2xl p-4 md:p-6 lg:col-span-12 flex flex-col gap-4">
                    <div className="h-5 w-32 rounded bg-pink-100/80" />
                    <div className="h-56 rounded-xl bg-pink-50/50 border border-pink-100" />
                  </div>
                </div>
              ) : periods.length === 0 && dailyFlows.length === 0 ? (
                <div className="flex flex-col bg-white/80 backdrop-blur-sm border border-pink-100 rounded-2xl p-4 md:p-6">
                  <div className="flex flex-col items-center justify-center h-[45svh]">
                    <Activity className="h-12 w-12 text-pink-500 mb-4" />
                    <p className="text-gray-500 text-lg">No insights yet.</p>
                    <p className="text-gray-400 text-sm text-center mt-1 mb-4">
                      Log your periods and flow in Dashboard to unlock cycle
                      insights.
                    </p>
                    <Button
                      onClick={() => router.push("/dashboard")}
                      className="bg-primary text-white"
                    >
                      Go to Dashboard
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
                  <div className="bg-white/80 backdrop-blur-sm border border-pink-100 rounded-2xl p-4 md:p-6 lg:col-span-5 h-full flex flex-col gap-3">
                    <div className="flex items-center justify-between">
                      <h3 className="font-semibold text-gray-500">Overview</h3>
                      <InfoTooltip
                        label="Disclaimer"
                        text="These insights and predictions are informational only and do not constitute medical advice. Consult a healthcare professional for medical concerns."
                        placement="bottom"
                      />
                    </div>

                    {periods.length === 0 || !insights ? (
                      <div className="flex flex-col items-center justify-center flex-1 min-h-[260px] text-center px-2">
                        <Activity className="h-10 w-10 text-pink-400 mb-3" />
                        <p className="text-gray-600 font-medium">
                          No period records yet.
                        </p>
                        <p className="text-gray-400 text-sm mt-1 mb-4 max-w-xs">
                          Kindly enter your period dates in Dashboard to see
                          cycle predictions, fertility, and regularity.
                        </p>
                        <Button
                          onClick={() => router.push("/dashboard")}
                          className="bg-primary text-white"
                        >
                          Go to Dashboard
                        </Button>
                      </div>
                    ) : (
                      <>
                        <AnimatedCircularProgressBar
                          currentDay={currentDay}
                          periodLength={
                            insights?.avgPeriodLength ||
                            userDefaults.defaultPeriodLength
                          }
                          cycleLength={totalDays}
                        />

                        <div className="space-y-3 mt-auto">
                          {/* Health Notice or Daily Tip */}
                          {healthWarnings.length > 0 ? (
                            <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3">
                              <p className="text-xs uppercase tracking-wide text-amber-600 mb-1 font-semibold">
                                Health Notice
                              </p>
                              <ul className="list-disc list-inside text-[12px] text-amber-700 space-y-1">
                                {healthWarnings.map((warning, idx) => (
                                  <li key={idx}>{warning}</li>
                                ))}
                              </ul>
                            </div>
                          ) : (
                            <div className="rounded-xl border border-pink-200 bg-pink-50 px-4 py-3 transition-all">
                              <p className="text-xs uppercase tracking-wide text-pink-500 mb-1 font-semibold">
                                Today&apos;s Insight
                              </p>
                              <p className="text-[12px] text-pink-700 leading-relaxed">
                                {dailySuggestion}
                              </p>
                            </div>
                          )}

                          {/* Graphical Pro Metrics */}
                          <div className="relative p-4 bg-linear-to-r from-pink-50 to-purple-50 rounded-xl border-2 border-pink-100 space-y-3">
                            <div className="grid grid-cols-2 gap-2">
                              <div className="p-2.5 rounded-xl bg-white/70 border border-pink-100">
                                <p className="text-[11px] uppercase text-gray-400 font-bold">
                                  Last Period
                                </p>
                                <p className="font-semibold text-base text-gray-700">
                                  {formatDate(
                                    cycleStats.lastPeriod?.startDate,
                                  ) || "No data"}
                                </p>
                              </div>
                              <div className="p-2.5 rounded-xl bg-white/70 border border-pink-100">
                                <p className="text-[11px] uppercase text-gray-400 font-bold">
                                  Next Period
                                </p>
                                <p className="font-semibold text-base text-gray-700">
                                  {(() => {
                                    const days = cycleStats.daysUntilNext;
                                    if (days === null) return "No data";
                                    if (days < 1) return "Soon";
                                    if (days === 1) return "In 1 day";
                                    return `In ${days} days`;
                                  })()}
                                </p>
                              </div>
                              <div className="p-2.5 rounded-xl bg-white/70 border border-pink-100">
                                <p className="text-[11px] uppercase text-gray-400 font-bold">
                                  Avg. Period
                                </p>
                                <p className="font-semibold text-base text-gray-700">
                                  {cycleStats.avgPeriodLength
                                    ? `${cycleStats.avgPeriodLength} Days`
                                    : "No data"}
                                </p>
                              </div>
                              <div className="p-2.5 rounded-xl bg-white/70 border border-pink-100">
                                <p className="text-[11px] uppercase text-gray-400 font-bold">
                                  Avg. Cycle
                                </p>
                                <p className="font-semibold text-base text-gray-700">
                                  {cycleStats.avgCycleLength
                                    ? `${cycleStats.avgCycleLength} Days`
                                    : "No data"}
                                </p>
                              </div>
                            </div>

                            {/* Graphical Fertility Window Bar */}
                            <div className="p-3 rounded-xl bg-white/80 border border-pink-100 space-y-2">
                              <div className="flex items-center justify-between">
                                <div className="flex items-center gap-1.5">
                                  <span className="text-xs uppercase text-gray-primary font-semibold">
                                    Fertility
                                  </span>
                                  <InfoTooltip
                                    label="Fertility Window"
                                    text="Dark red marks your last period, green marks the fertile window (4 days before to 1 day after ovulation), bright red marks your next expected period, and the arrow marks today. Tap any to view dates."
                                    align="left"
                                  />
                                </div>
                                <span
                                  className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${
                                    isFertile === null
                                      ? "bg-gray-100 text-gray-500"
                                      : isFertile
                                        ? "bg-green-100 text-green-700 border border-green-200"
                                        : "bg-red-100 text-red-700 border border-red-200"
                                  }`}
                                >
                                  {isFertile === null
                                    ? "No data"
                                    : isFertile
                                      ? "High 🌱"
                                      : "Low"}
                                </span>
                              </div>

                              <div className="pt-4 pb-1">
                                <div className="relative h-2.5 w-full rounded-full bg-gray-100 overflow-visible">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setActiveFertilityInfo((prev) =>
                                        prev === "period" ? null : "period",
                                      )
                                    }
                                    aria-label="Show last period date range"
                                    className={`absolute left-0 top-0 h-full rounded-full bg-red-800 hover:bg-red-900 transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-red-900 ${
                                      activeFertilityInfo === "period"
                                        ? "ring-2 ring-red-900/50"
                                        : ""
                                    }`}
                                    style={{
                                      width: `${fertilityVisual.periodWidthPct}%`,
                                    }}
                                  />
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setActiveFertilityInfo((prev) =>
                                        prev === "range" ? null : "range",
                                      )
                                    }
                                    aria-label="Show fertile window date range"
                                    className={`absolute top-0 h-full rounded-full bg-emerald-400 hover:bg-emerald-500 transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-emerald-600 ${
                                      activeFertilityInfo === "range"
                                        ? "ring-2 ring-emerald-600/50"
                                        : ""
                                    }`}
                                    style={{
                                      left: `${fertilityVisual.startPct}%`,
                                      width: `${fertilityVisual.widthPct}%`,
                                    }}
                                  />
                                  {fertilityVisual.nextPeriodWidthPct > 0 && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setActiveFertilityInfo((prev) =>
                                          prev === "next" ? null : "next",
                                        )
                                      }
                                      aria-label="Show next period date range"
                                      className={`absolute top-0 h-full rounded-full bg-red-500 hover:bg-red-400 transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-red-500 ${
                                        activeFertilityInfo === "next"
                                          ? "ring-2 ring-red-500/50"
                                          : ""
                                      }`}
                                      style={{
                                        left: `${fertilityVisual.nextPeriodStartPct}%`,
                                        width: `${fertilityVisual.nextPeriodWidthPct}%`,
                                      }}
                                    />
                                  )}
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setActiveFertilityInfo((prev) =>
                                        prev === "today" ? null : "today",
                                      )
                                    }
                                    aria-label="Show today's date"
                                    style={{
                                      left: `${fertilityVisual.todayPct}%`,
                                    }}
                                    className="group absolute -top-4 -translate-x-1/2 flex flex-col items-center cursor-pointer px-2 py-0.5 focus-visible:outline-none"
                                  >
                                    <span
                                      className={`inline-flex items-center justify-center transition-transform group-hover:scale-110 ${
                                        activeFertilityInfo === "today"
                                          ? "text-pink-600 scale-110"
                                          : "text-primary"
                                      }`}
                                    >
                                      <svg
                                        width="12"
                                        height="10"
                                        viewBox="0 0 12 10"
                                        fill="currentColor"
                                        aria-hidden="true"
                                      >
                                        <path d="M6 9.5L1 1.5C0.7 1 1.1 0.5 1.7 0.5H10.3C10.9 0.5 11.3 1 11 1.5L6 9.5Z" />
                                      </svg>
                                    </span>
                                    <span
                                      className={`mt-0.5 block h-3 w-0.5 rounded-full ${
                                        activeFertilityInfo === "today"
                                          ? "bg-pink-600"
                                          : "bg-primary"
                                      }`}
                                    />
                                  </button>
                                </div>
                              </div>

                              {activeFertilityInfo && (
                                <div
                                  className={`flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs border ${
                                    activeFertilityInfo === "period"
                                      ? "bg-red-100 border-red-300 text-red-900"
                                      : activeFertilityInfo === "next"
                                        ? "bg-red-50 border-red-200 text-red-700"
                                        : activeFertilityInfo === "range"
                                          ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                                          : "bg-slate-50 border-slate-200 text-primary"
                                  }`}
                                >
                                  <span className="font-medium">
                                    {activeFertilityInfo === "period"
                                      ? fertilityVisual.periodLabel
                                        ? `Last period: ${fertilityVisual.periodLabel}`
                                        : "Last period dates unavailable"
                                      : activeFertilityInfo === "next"
                                        ? fertilityVisual.nextPeriodLabel
                                          ? `Next period: ${fertilityVisual.nextPeriodLabel}`
                                          : "Next period dates unavailable"
                                        : activeFertilityInfo === "range"
                                          ? fertilityVisual.rangeLabel
                                            ? `Fertile window: ${fertilityVisual.rangeLabel}`
                                            : "Fertile window unavailable"
                                          : `Today: ${formatDate(new Date())} (Day ${currentDay})`}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => setActiveFertilityInfo(null)}
                                    className="text-[11px] opacity-60 hover:opacity-100 cursor-pointer shrink-0"
                                    aria-label="Close date info"
                                  >
                                    ✕
                                  </button>
                                </div>
                              )}
                            </div>

                            {/* Graphical Cycle Regularity Gauge */}
                            <div
                              className={`p-3 rounded-xl border space-y-2 ${
                                cycleRegularity.score === null
                                  ? "bg-gray-50/90 border-gray-200"
                                  : "bg-white/80 border-pink-200"
                              }`}
                            >
                              <div className="flex items-center justify-between">
                                <div className="flex items-center gap-1.5">
                                  <span className="text-xs uppercase text-gray-primary font-semibold">
                                    Regularity
                                  </span>
                                  <InfoTooltip
                                    label="Cycle Regularity"
                                    text="Calculated from variation (standard deviation) across at least 3 completed cycles. Higher % means more consistent cycle lengths."
                                    align="left"
                                  />
                                </div>
                                <span
                                  className={`text-xs font-semibold ${
                                    cycleRegularity.score === null
                                      ? "text-gray-500"
                                      : "text-pink-600"
                                  }`}
                                >
                                  {cycleRegularity.score === null
                                    ? cycleRegularity.label
                                    : `${cycleRegularity.score}% · ${cycleRegularity.label}`}
                                </span>
                              </div>

                              <div
                                className={`relative h-2.5 w-full rounded-full ${
                                  cycleRegularity.score === null
                                    ? "bg-gray-200 overflow-visible"
                                    : "bg-pink-100 overflow-hidden"
                                }`}
                              >
                                {cycleRegularity.score === null ? (
                                  <span
                                    className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 inline-flex h-5 w-5 items-center justify-center rounded-full bg-gray-100 border border-gray-300 text-gray-500 shadow-xs"
                                    title="Log 3+ cycles to unlock regularity"
                                  >
                                    <Lock className="h-2.5 w-2.5" />
                                  </span>
                                ) : (
                                  <div
                                    className={`h-full rounded-full transition-all duration-500 ${
                                      cycleRegularity.score >= 75
                                        ? "bg-emerald-500"
                                        : cycleRegularity.score >= 50
                                          ? "bg-pink-500"
                                          : "bg-amber-500"
                                    }`}
                                    style={{
                                      width: `${cycleRegularity.score}%`,
                                    }}
                                  />
                                )}
                              </div>
                            </div>
                          </div>
                        </div>
                      </>
                    )}
                  </div>

                  <div className="bg-white/80 backdrop-blur-sm border border-pink-100 rounded-2xl p-4 md:p-6 lg:col-span-7 h-full flex flex-col">
                    <h3 className="font-semibold text-gray-500 mb-3">
                      Flow Intensity
                    </h3>
                    {!hasCurrentMonthFlow ? (
                      <div className="flex flex-col items-center justify-center flex-1 min-h-[260px] text-center px-2">
                        <Droplets className="h-10 w-10 text-pink-400 mb-3" />
                        <p className="text-gray-600 font-medium">
                          {monthlyFlowData.length === 0
                            ? "No flow data yet."
                            : "No flow data for this month."}
                        </p>
                        <p className="text-gray-400 text-sm mt-1 mb-4 max-w-xs">
                          {monthlyFlowData.length === 0
                            ? "Kindly enter some flow data in Dashboard to see your flow intensity chart."
                            : "Log your flow for the current month in Dashboard to see your flow intensity chart."}
                        </p>
                        <Button
                          onClick={() => router.push("/dashboard")}
                          className="bg-primary text-white"
                        >
                          Go to Dashboard
                        </Button>
                      </div>
                    ) : (
                      <FlowChart data={monthlyFlowData} />
                    )}
                  </div>

                  <div className="bg-white/80 backdrop-blur-sm border border-pink-100 rounded-2xl p-4 md:p-6 lg:col-span-12">
                    <h3 className="font-semibold text-gray-500 mb-3">
                      Period Length
                    </h3>
                    {monthlyPeriodData.length === 0 ? (
                      <div className="flex flex-col items-center justify-center min-h-[230px] text-center px-2">
                        <TrendingUp className="h-10 w-10 text-pink-400 mb-3" />
                        <p className="text-gray-600 font-medium">
                          No period length data yet.
                        </p>
                        <p className="text-gray-400 text-sm mt-1 mb-4 max-w-sm">
                          {periods.length === 0
                            ? "Kindly enter your period data in Dashboard to see period length trends."
                            : "Add an end date to a logged period in Dashboard to view period length trends."}
                        </p>
                        <Button
                          onClick={() => router.push("/dashboard")}
                          className="bg-primary text-white"
                        >
                          Go to Dashboard
                        </Button>
                      </div>
                    ) : (
                      <LineChart data={monthlyPeriodData} />
                    )}
                  </div>
                </div>
              )}
            </TabsContent>

            {/* TAB 2: CLARITY AI */}
            <TabsContent value="clarity">
              {!insights ? (
                <div className="flex flex-col bg-white/80 backdrop-blur-sm border border-pink-100 rounded-2xl p-4 md:p-6">
                  <div className="flex flex-col items-center justify-center h-[45svh]">
                    <Brain className="h-12 w-12 text-pink-500 mb-4" />
                    <p className="text-gray-500 text-lg">No cycle data yet.</p>
                    <p className="text-gray-400 text-sm text-center mt-1 mb-4">
                      Log your periods in Dashboard to unlock Your Assistant.
                    </p>
                    <Button
                      onClick={() => router.push("/dashboard")}
                      className="bg-primary text-white"
                    >
                      Go to Dashboard
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="flex-1 space-y-4">
                  {conversationHistory.length > 0 && (
                    <div className="space-y-3">
                      {conversationHistory.map((msg, idx) => (
                        <motion.div
                          key={idx}
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.2 }}
                        >
                          <Card
                            className={`rounded-2xl border max-w-[85%] ${
                              msg.role === "user"
                                ? "ml-auto bg-primary/15 border-primary/30 shadow-sm"
                                : "mr-auto bg-white/80 border-gray-200 shadow"
                            }`}
                          >
                            <CardContent className="p-4 md:p-6">
                              <p className="text-xs font-semibold text-muted-foreground mb-1">
                                {msg.role === "user" ? "You" : "Terriva"} •{" "}
                                {msg.time}
                              </p>
                              <div
                                className={`prose prose-sm max-w-none ${
                                  msg.role === "user"
                                    ? "text-primary"
                                    : "text-gray-800"
                                }`}
                              >
                                <ReactMarkdown
                                  components={{
                                    p: ({ ...props }) => (
                                      <p className="my-1" {...props} />
                                    ),
                                    ul: ({ ...props }) => (
                                      <ul
                                        className="list-disc pl-4 my-1"
                                        {...props}
                                      />
                                    ),
                                    ol: ({ ...props }) => (
                                      <ol
                                        className="list-decimal pl-4 my-1"
                                        {...props}
                                      />
                                    ),
                                    li: ({ ...props }) => (
                                      <li className="my-0" {...props} />
                                    ),
                                  }}
                                >
                                  {msg.content}
                                </ReactMarkdown>
                              </div>
                            </CardContent>
                          </Card>
                        </motion.div>
                      ))}
                      <div ref={bottomRef} />
                    </div>
                  )}

                  {asking && (
                    <motion.div
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      className="mr-auto bg-white/80 border border-gray-200 rounded-2xl px-4 py-3 w-fit shadow"
                    >
                      <p className="text-sm text-gray-700">
                        Terriva is typing
                        <span className="animate-pulse">...</span>
                      </p>
                    </motion.div>
                  )}

                  <Card className="bg-white/90 border-2 border-pink-200/80 shadow-sm backdrop-blur-xl rounded-2xl h-fit">
                    <CardContent className="p-5 md:p-6 space-y-3">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2 text-xs text-muted-foreground">
                          <span>
                            Questions: {questionCount}/{MAX_QUESTIONS}
                          </span>
                          {questionCount >= MAX_QUESTIONS && (
                            <AlertCircle className="h-4 w-4 text-amber-500" />
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          {conversationHistory.length > 0 && (
                            <Button
                              onClick={handleResetChat}
                              variant="ghost"
                              className="text-red-500 hover:bg-red-50 flex items-center gap-1.5 h-8"
                              size="sm"
                            >
                              <RotateCcw className="h-3 w-3" />
                              New Chat
                            </Button>
                          )}
                          <InfoTooltip
                            label="Disclaimer"
                            text="Assistant responses are informational only and not medical advice. Consult a doctor for persistent or severe symptoms."
                          />
                        </div>
                      </div>

                      <div className="flex flex-col sm:flex-row gap-3 items-stretch">
                        <Input
                          placeholder="Ask anything to Terriva..."
                          value={question}
                          disabled={asking || questionCount >= MAX_QUESTIONS}
                          onChange={(e) => {
                            triggerFeedback("tick");
                            setQuestion(e.target.value);
                          }}
                          onKeyDown={(e) => e.key === "Enter" && handleAsk()}
                          className="h-12 bg-white px-4 rounded-xl border-2 border-primary/25 shadow-xs focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/15 transition-all"
                        />

                        <Button
                          onClick={() => {
                            triggerFeedback("tap");
                            handleAsk();
                          }}
                          disabled={asking || questionCount >= MAX_QUESTIONS}
                          className="h-12 px-8 bg-primary text-white flex items-center gap-2 rounded-xl cursor-pointer shrink-0"
                        >
                          <Brain className="h-4 w-4" />
                          {asking ? "Thinking..." : "Ask"}
                        </Button>
                      </div>

                      {questionCount >= MAX_QUESTIONS && (
                        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200">
                          <p className="text-xs text-amber-800">
                            Limit of 5 questions reached. Click New Chat to
                            continue.
                          </p>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                </div>
              )}
            </TabsContent>
          </TabsContents>
        </Tabs>
      </div>
    </div>
  );
}
