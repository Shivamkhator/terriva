"use client";
import React, { useState, useEffect, useMemo } from "react";
import {
    Tabs,
    TabsContent,
    TabsContents,
    TabsList,
    TabsTrigger,
} from '@/components/animate-ui/components/radix/tabs';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Slider } from "@/components/ui/slider";
import { ChevronDown, ChevronRightIcon, Trash2, Save, Calendar as CalendarIcon, TrendingUp, Activity, ArrowRight } from "lucide-react";
import { Calendar } from "@/components/ui/calendar";
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from "@/components/ui/popover";
import { Checkbox } from "@/components/ui/checkbox";
import { type DateRange } from "react-day-picker";
import { useRouter } from "next/navigation";
import { Session } from "next-auth";
import { toast } from "sonner"
import type {
    SerializedPeriod,
    SerializedFlow,
    SerializedCycleInsight,
} from "@/lib/userData";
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

const TIME_GREETINGS = {
    morning: [
        "Good Morning, Sunshine",
        "Rise & Shine",
        "Fresh Morning Glow",
        "Morning Radiance",
    ],
    afternoon: [
        "Good Afternoon",
        "Sunny Afternoon",
        "Midday Check-in",
        "Afternoon Calm",
    ],
    evening: [
        "Good Evening",
        "Cozy Evening",
        "Golden Hour Vibes",
        "Evening Unwind",
    ],
    night: [
        "Peaceful Night",
        "Sweet Dreams, Moonlight",
        "Rest Easy Tonight",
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
    { value: 0, label: "None", color: "#", textColor: "#2A2A2A" },
    { value: 1, label: "Light", color: "#E9D5E1", textColor: "#2A2A2A" },
    { value: 2, label: "Medium", color: "#FBBBCE", textColor: "#2A2A2A" },
    { value: 3, label: "Heavy", color: "#FCA5AC", textColor: "#2A2A2A" },
];

export default function DashboardClient({
    initialPeriods,
    initialFlows,
    initialInsights,
}: DashboardClientProps) {
    const [insights, setInsights] = React.useState<SerializedCycleInsight>(initialInsights ?? null);
    const [, setLoadingInsights] = React.useState(
        initialInsights === undefined
    );
    const tapTrackerRef = React.useRef<{
        dateStr: string | null;
        count: number;
        timer: ReturnType<typeof setTimeout> | null;
    }>({ dateStr: null, count: 0, timer: null });
    const flowDirtyRef = React.useRef(false);
    const periodDirtyRef = React.useRef(false);
    const flowAutosaveTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
    const periodAutosaveTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
    const [flowDate, setFlowDate] = React.useState<Date | undefined>(undefined);
    const [flow, setFlow] = React.useState(1);
    const [openFlowDate, setOpenFlowDate] = React.useState(false);

    const [selectedDate, setSelectedDate] = React.useState<string | null>(null);

    const router = useRouter();

    // Period tracking state
    const [openStart, setOpenStart] = React.useState(false);
    const [openEnd, setOpenEnd] =
        React.useState(false);
    const [hasEnded, setHasEnded] = React.useState(false);
    const [dateRange, setDateRange] = React.useState<DateRange>({
        from: undefined,
        to: undefined,
    });

    const [periods, setPeriods] = React.useState<Period[]>(() =>
        initialPeriods
            ? initialPeriods.map((p) => ({
                id: p.id,
                startDate: new Date(p.startDate),
                endDate: p.endDate ? new Date(p.endDate) : undefined,
                dailyFlows: [],
            }))
            : []
    );
    const [loadingPeriods, setLoadingPeriods] = React.useState(!initialPeriods);
    const [dailyFlows, setDailyFlows] = React.useState<DailyFlow[]>(() =>
        initialFlows
            ? initialFlows.map((f) => ({
                date: new Date(f.date).toISOString().split("T")[0],
                intensity: f.intensity,
            }))
            : []
    );
    const [historyMonth, setHistoryMonth] = React.useState<Date>(new Date());

    const [greeting, setGreeting] = useState("");
    useEffect(() => {
        setGreeting(getTimeBasedGreeting());
    }, []);

    const [savingFlow, setSavingFlow] = useState(false);
    const [savingPeriod, setSavingPeriod] = useState(false);

    // Confirmation dialog state
    const [deleteFlowDate, setDeleteFlowDate] = useState<string | null>(null);
    const [deletePeriodId, setDeletePeriodId] = useState<string | null>(null);

    const activePeriod = useMemo(() => {
        return periods.find(p => !p.endDate) ?? null;
    }, [periods]);

    const activePeriodDay = useMemo(() => {
        if (!activePeriod) return null;

        const start = new Date(activePeriod.startDate);
        const today = new Date();

        start.setHours(0, 0, 0, 0);
        today.setHours(0, 0, 0, 0);

        return (
            Math.floor(
                (today.getTime() - start.getTime()) /
                (1000 * 60 * 60 * 24)
            ) + 1
        );
    }, [activePeriod]);

    const today = React.useMemo(() => {
        const t = new Date();
        t.setHours(0, 0, 0, 0);
        return t;
    }, []);

    const skipInitialInsightsFetch = React.useRef(initialInsights !== undefined);

    useEffect(() => {
        if (initialPeriods && initialFlows) {
            setLoadingPeriods(false);
            return;
        }

        setLoadingPeriods(true);
        const loadData = async () => {
            try {
                const [periodsRes, flowsRes] = await Promise.all([
                    fetch('/api/periods'),
                    fetch('/api/flows'),
                ]);
                if (periodsRes.ok) {
                    const periodsData = await periodsRes.json();
                    setPeriods(periodsData.map((p: SerializedPeriod) => ({
                        ...p,
                        startDate: new Date(p.startDate),
                        endDate: p.endDate ? new Date(p.endDate) : undefined,
                        dailyFlows: [],
                    })));
                }

                if (flowsRes.ok) {
                    const flowsData = await flowsRes.json();
                    setDailyFlows(flowsData.map((f: SerializedFlow) => ({
                        date: new Date(f.date).toISOString().split('T')[0],
                        intensity: f.intensity,
                    })));
                }
            } catch (error) {
                console.error('Error loading data:', error);
            }
        };
        loadData().finally(() => setLoadingPeriods(false));
    }, [initialPeriods, initialFlows]);
    // Sort periods by actual start date (most recent first) for display
    const sortedPeriods = React.useMemo(() => {
        return [...periods].sort((a, b) => b.startDate.getTime() - a.startDate.getTime());
    }, [periods]);

    useEffect(() => {
        if (skipInitialInsightsFetch.current) {
            skipInitialInsightsFetch.current = false;
            return;
        }

        let isMounted = true;
        const loadInsights = async () => {
            try {
                const res = await fetch("/api/insights");
                if (!res.ok) {
                    if (isMounted)
                        setInsights(null);
                } else {
                    const data = await res.json();
                    if (isMounted) {
                        setInsights(data);
                    }
                }
            } catch (err) {
                console.error("Failed to load insights", err);
                setInsights(null);
            } finally {
                setLoadingInsights(false);
            }
        };

        loadInsights();
        return () => { isMounted = false; };
    }, [periods.length, flowDate]);

    const startDate = dateRange?.from ? formatDate(dateRange.from) : "Start date";
    const endDate = dateRange?.to ? formatDate(dateRange.to) : "End date";

    const periodLength =
        dateRange.from && dateRange.to
            ? Math.round(
                (dateRange.to.getTime() - dateRange.from.getTime()) /
                (1000 * 60 * 60 * 24)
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
    const saveFlow = React.useCallback(async (targetDate: Date, intensityValue: number, isAuto = false) => {
        setSavingFlow(true);
        flowDirtyRef.current = false;
        const dateStr = toLocalDateKey(targetDate);

        try {
            const response = await fetch('/api/flows', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ date: dateStr, intensity: intensityValue }),
            });

            if (response.ok) {
                setDailyFlows(prev => {
                    const existingIndex = prev.findIndex(f => f.date === dateStr);
                    if (existingIndex >= 0) {
                        const updated = [...prev];
                        updated[existingIndex] = { date: dateStr, intensity: intensityValue };
                        return updated;
                    }
                    return [...prev, { date: dateStr, intensity: intensityValue }];
                });
                toast.success(isAuto ? 'Flow auto-saved' : 'Flow saved successfully');
            } else {
                console.error('Failed to save flow');
                toast.error('Failed to save flow');
            }
        } catch (error) {
            console.error('Error saving flow:', error);
            toast.error("Something went wrong saving flow");
        } finally {
            setSavingFlow(false);
        }
    }, []);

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

    const savePeriod = React.useCallback(async (fromDate: Date, toDate?: Date, isAuto = false) => {
        setSavingPeriod(true);
        periodDirtyRef.current = false;
        try {
            const response = await fetch('/api/periods', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    startDate: fromDate.toISOString(),
                    endDate: toDate ? toDate.toISOString() : null,
                }),
            });

            if (response.ok) {
                const newPeriod = await response.json();
                setPeriods(prev => {
                    const periodFlows = dailyFlows.filter(f => {
                        const d = new Date(f.date);
                        const isAfterStart = d >= fromDate;
                        const isBeforeEnd = toDate ? d <= toDate : true;
                        return isAfterStart && isBeforeEnd;
                    });
                    const entry = {
                        id: newPeriod.id,
                        startDate: new Date(newPeriod.startDate),
                        endDate: newPeriod.endDate ? new Date(newPeriod.endDate) : undefined,
                        dailyFlows: periodFlows,
                    };
                    const idx = prev.findIndex(p => p.id === newPeriod.id);
                    if (idx >= 0) {
                        const updated = [...prev];
                        updated[idx] = entry;
                        return updated;
                    }
                    return [...prev, entry];
                });
                resetPeriodForm();
                toast.success(isAuto ? 'Period auto-saved' : 'Period saved successfully');
            } else {
                console.error('Failed to save period');
                toast.error('Failed to save period');
            }
        } catch (error) {
            console.error('Error saving period:', error);
            toast.error("Something went wrong saving period");
        } finally {
            setSavingPeriod(false);
        }
    }, [dailyFlows, resetPeriodForm]);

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
                method: 'DELETE',
            });

            if (response.ok) {
                const newPeriods = periods.filter(p => p.id !== id);
                setPeriods(newPeriods);
                toast.success('Period deleted');
            } else {
                console.error('Failed to delete period');
                toast.error('Failed to delete period');
            }
        } catch (error) {
            console.error('Error deleting period:', error);
            toast.error('Something went wrong');
        } finally {
            setSavingPeriod(false);
            setDeletePeriodId(null);
        }
    };

    const deleteFlow = async (dateStr: string) => {
        try {
            const response = await fetch('/api/flows', {
                method: 'DELETE',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ date: dateStr }),
            });

            if (response.ok) {
                setDailyFlows(prev => prev.filter(f => f.date !== dateStr));
                setSelectedDate(null);
                toast.success('Flow data deleted');
            } else {
                console.error('Failed to delete flow');
                toast.error('Failed to delete flow');
            }
        } catch (error) {
            console.error('Error deleting flow:', error);
            toast.error('Something went wrong');
        } finally {
            setDeleteFlowDate(null);
        }
    };

    function calculateNextPeriodDays() {
        if (!insights?.nextPeriodDate) return null;
        const todayMidnight = new Date();
        todayMidnight.setHours(0, 0, 0, 0);
        const nextPeriod = new Date(insights.nextPeriodDate);
        nextPeriod.setHours(0, 0, 0, 0);
        return Math.floor(
            (nextPeriod.getTime() - todayMidnight.getTime()) / (1000 * 60 * 60 * 24)
        );
    }

    // Get current flow for selected date
    const currentFlowForDate = React.useMemo(() => {
        if (!flowDate) return null;
        const dateStr = toLocalDateKey(flowDate);
        return dailyFlows.find(f => f.date === dateStr);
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

    // 1-second debounced autosave for flow changes
    useEffect(() => {
        if (!flowDirtyRef.current || !flowDate || savingFlow) return;

        if (flowAutosaveTimerRef.current) {
            clearTimeout(flowAutosaveTimerRef.current);
        }

        flowAutosaveTimerRef.current = setTimeout(() => {
            saveFlow(flowDate, flow, true);
        }, 1000);

        return () => {
            if (flowAutosaveTimerRef.current) {
                clearTimeout(flowAutosaveTimerRef.current);
            }
        };
    }, [flow, flowDate, savingFlow, saveFlow]);

    // 1-second debounced autosave for period selection
    useEffect(() => {
        if (!periodDirtyRef.current || !dateRange.from || savingPeriod) return;
        if (hasEnded && (!dateRange.to || dateRange.to < dateRange.from)) return;

        if (periodAutosaveTimerRef.current) {
            clearTimeout(periodAutosaveTimerRef.current);
        }

        const from = dateRange.from;
        const to = dateRange.to;
        periodAutosaveTimerRef.current = setTimeout(() => {
            savePeriod(from, to, true);
        }, 1000);

        return () => {
            if (periodAutosaveTimerRef.current) {
                clearTimeout(periodAutosaveTimerRef.current);
            }
        };
    }, [dateRange, hasEnded, savingPeriod, savePeriod]);

    return (
        <div className="min-h-screen">
            <div className="flex w-full max-w-5xl mx-auto flex-col gap-2 p-4 md:p-8">

                {/* Header */}
                <div className="relative overflow-hidden rounded-2xl bg-primary p-8 text-white">

                    <div className="pointer-events-none absolute -top-1/2 -right-[10%] h-[200px] w-[300px] rounded-full bg-white/10"></div>
                    <div className="pointer-events-none absolute -bottom-[30%] -left-[5%] h-[200px] w-[200px] rounded-full bg-white/10"></div>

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
                                        <span>
                                            You are on day {activePeriodDay} of your period
                                        </span>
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

                                {insights ? (<Button onClick={() => router.push("/insights")} className="bg-white/20 hover:bg-white/30 text-white font-medium h-10 flex items-center gap-2">
                                    View Insights
                                    <ChevronRightIcon className=" hidden md:block h-4 w-4" />
                                </Button>) : (<Button className="bg-white/20 text-white font-medium h-10 flex items-center gap-2 disabled:bg-gray-300/30 disabled:text-gray-200 disabled:border disabled:border-white/20 disabled:opacity-100 disabled:cursor-not-allowed" disabled>
                                    Yet to Unlock
                                </Button>)}

                            </div>

                        </div>
                    </div>
                </div>

                {/* Main Tabs */}
                <Tabs defaultValue="periods" className="w-full">
                    <TabsList className="w-full bg-white/80 backdrop-blur-sm">
                        <TabsTrigger value="periods" className="text-gray-primary data-[state=active]:text-primary rounded-2xl">
                            Track Period
                        </TabsTrigger>
                        <TabsTrigger value="flow" className="text-gray-primary data-[state=active]:text-primary rounded-2xl">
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
                                                    {flowDate ? `Logging flow for ${formatDate(flowDate)}` : 'Select a date to log flow'}
                                                </p>
                                            </div>

                                            <div className="space-y-2">
                                                <Popover open={openFlowDate} onOpenChange={setOpenFlowDate}>
                                                    <PopoverTrigger asChild>
                                                        <Button
                                                            variant="outline"
                                                            id="flow-date"
                                                            className="w-full justify-between font-normal h-12 border-2 hover:border-pink-300"
                                                        >
                                                            <span className="text-sm">{flowDate ? formatDate(flowDate) : "Select Date"}</span>
                                                            <ChevronDown className="ml-2 h-4 w-4 shrink-0 text-pink-500" />
                                                        </Button>
                                                    </PopoverTrigger>
                                                    <PopoverContent className="w-auto overflow-hidden p-0" align="start">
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
                                                <div className="bg-linear-to-r from-pink-50 to-purple-50 rounded-xl p-6 border-2 border-pink-100">
                                                    <Slider
                                                        value={[flow]}
                                                        min={0}
                                                        max={3}
                                                        step={1}
                                                        onValueChange={([v]) => {
                                                            if (v != null) {
                                                                flowDirtyRef.current = true;
                                                                setFlow(v);
                                                            }
                                                        }}
                                                        className="cursor-pointer mb-6"
                                                    />
                                                    <div className="grid grid-cols-4 gap-1.5 sm:gap-3 mt-2 w-full">
                                                        {FLOW_STATES.map((f) => (
                                                            <button
                                                                key={f.value}
                                                                onClick={() => {
                                                                    flowDirtyRef.current = true;
                                                                    setFlow(f.value);
                                                                }}
                                                                className={`w-full py-2 px-1 sm:px-3 rounded-lg border-2 text-center transition-all duration-200 ${flow === f.value
                                                                    ? 'border-pink-400 scale-[1.03]'
                                                                    : 'border-gray-200 hover:border-pink-200'
                                                                    }`}
                                                                style={{
                                                                    backgroundColor: f.color,
                                                                }}
                                                            >
                                                                <span
                                                                    className="text-xs sm:text-sm font-semibold truncate block"
                                                                    style={{ color: f.textColor }}
                                                                >
                                                                    {f.label}
                                                                </span>
                                                            </button>
                                                        ))}
                                                    </div>
                                                </div>
                                            </div>

                                            <Button
                                                onClick={handleLogFlow}
                                                disabled={!flowDate || savingFlow}
                                                className="w-full h-12 bg-primary text-white cursor-pointer disabled:bg-gray-300 disabled:text-gray-500 disabled:opacity-100 disabled:cursor-not-allowed"
                                            >
                                                {savingFlow ? (
                                                    <span className="flex items-center gap-2">
                                                        <span className="animate-spin h-4 w-4 border-2 border-white border-t-transparent rounded-full" />
                                                        Saving...
                                                    </span>
                                                ) : (
                                                    <>
                                                        <Save className="h-4 w-4 mr-2" /> Save Flow
                                                    </>)}
                                            </Button>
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
                                                                className="w-full justify-between font-normal h-12 border-2 hover:border-pink-300"
                                                            >
                                                                <span className="text-sm">{startDate}</span>
                                                                <ChevronDown className="ml-2 h-4 w-4 shrink-0 text-pink-500" />
                                                            </Button>
                                                        </PopoverTrigger>
                                                        <PopoverContent className="w-auto overflow-hidden p-0" align="start">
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
                                                                        setDateRange({ from: undefined, to: undefined });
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

                                                <div className="flex items-center gap-3 p-4 mt-6 bg-pink-50 rounded-lg border border-pink-200">
                                                    <Checkbox
                                                        id="has-ended"
                                                        checked={hasEnded}
                                                        onCheckedChange={(checked) => {
                                                            const value = checked === true;
                                                            periodDirtyRef.current = true;
                                                            setHasEnded(value);
                                                            if (!value) {
                                                                setDateRange((prev) => ({ from: prev.from, to: undefined }));
                                                            }
                                                        }}
                                                        className="border-pink-400 data-[state=checked]:bg-primary"
                                                    />

                                                    <Label htmlFor="has-ended" className="text-sm font-medium cursor-pointer">
                                                        My period has ended
                                                    </Label>
                                                </div>


                                                {hasEnded && (
                                                    <div className="space-y-2">
                                                        <Popover open={openEnd} onOpenChange={setOpenEnd}>
                                                            <PopoverTrigger asChild>
                                                                <Button
                                                                    variant="outline"
                                                                    id="end-date"
                                                                    className="w-full justify-between font-normal h-12 border-2 hover:border-pink-300 disabled:bg-gray-100 disabled:text-gray-400 disabled:border-gray-200 disabled:opacity-100"
                                                                    disabled={!hasEnded || !dateRange.from}
                                                                >
                                                                    <span className="text-sm">{endDate}</span>
                                                                    <ChevronDown className="ml-2 h-4 w-4 shrink-0 text-pink-500" />
                                                                </Button>
                                                            </PopoverTrigger>
                                                            <PopoverContent className="w-auto overflow-hidden p-0" align="start">
                                                                <Calendar
                                                                    mode="single"
                                                                    selected={dateRange.to}
                                                                    defaultMonth={dateRange.to ?? dateRange.from ?? today}
                                                                    captionLayout="dropdown"
                                                                    className="border-0 w-[16rem]"
                                                                    modifiers={modifiers}
                                                                    disabled={(date) => {
                                                                        const d = new Date(date);
                                                                        d.setHours(0, 0, 0, 0);
                                                                        const isBeforeStart = dateRange.from ? d < dateRange.from : false;
                                                                        const isInFuture = d > today;
                                                                        return isBeforeStart || isInFuture;
                                                                    }}
                                                                    onSelect={(date) => {
                                                                        periodDirtyRef.current = true;
                                                                        setDateRange((prev) => {
                                                                            if (!date) {
                                                                                return { from: prev.from, to: undefined };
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
                                            </div>

                                            {periodLength && dateRange.from && dateRange.to && (
                                                <div className="p-3 bg-purple-50 rounded-lg border border-purple-200">
                                                    <p className="text-sm text-purple-700">
                                                        {periodLength < 1 ? <span className="text-red-600"> End date cannot be before start date</span> : (<>

                                                            <span className="font-semibold">Duration:</span> {periodLength} day{periodLength > 1 ? "s" : ""}</>)}
                                                    </p>
                                                </div>
                                            )}

                                            <Button
                                                onClick={handleSavePeriod}
                                                disabled={!dateRange.from || savingPeriod}
                                                className="w-full h-12 bg-primary text-white mb-4 cursor-pointer disabled:bg-gray-300 disabled:text-gray-500 disabled:opacity-100 disabled:cursor-not-allowed"
                                            >
                                                {savingPeriod ? (
                                                    <span className="flex items-center gap-2">
                                                        <span className="animate-spin h-4 w-4 border-2 border-white border-t-transparent rounded-full" />
                                                        Saving...
                                                    </span>
                                                ) : (
                                                    <>
                                                        <CalendarIcon className="h-4 w-4 mr-2" /> Save Period
                                                    </>
                                                )}
                                            </Button>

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
                                <p className="text-sm text-muted-foreground mb-2">No tracking data yet</p>
                                <p className="text-xs text-muted-foreground">Start logging your periods and daily flow above!</p>
                            </div>
                        ) : (
                            <div className="space-y-6">
                                <Calendar
                                    mode="single"
                                    month={historyMonth}
                                    onMonthChange={setHistoryMonth}
                                    className="bg-linear-to-br from-white to-pink-50/30 w-full rounded-xl border-2 border-pink-100 p-4"
                                    captionLayout="dropdown"
                                    modifiers={{
                                        period: periods.flatMap(period => {
                                            const start = new Date(period.startDate);
                                            const end = period.endDate ? new Date(period.endDate) : start;
                                            const dates: Date[] = [];
                                            for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
                                                dates.push(new Date(d));
                                            }
                                            return dates;
                                        }),
                                        predicted: insights?.nextPeriodDate ? [new Date(insights.nextPeriodDate)] : [],
                                    }}
                                    components={{

                                        Day: (props: { day?: { date: Date } }) => {
                                            const { day } = props;
                                            if (!day) return <div />;

                                            const date = day.date;
                                            const dateStr = toLocalDateKey(date);
                                            const flow = dailyFlows.find(f => f.date === dateStr);
                                            const flowState = flow ? FLOW_STATES[flow.intensity] : null;

                                            let isPeriodDay = false;
                                            let periodDayNumber = 0;

                                            for (const period of periods) {
                                                const start = new Date(period.startDate);
                                                start.setHours(0, 0, 0, 0);
                                                const end = period.endDate ? new Date(period.endDate) : start;
                                                end.setHours(0, 0, 0, 0);
                                                const checkDate = new Date(date);
                                                checkDate.setHours(0, 0, 0, 0);

                                                if (checkDate >= start && checkDate <= end) {
                                                    isPeriodDay = true;
                                                    periodDayNumber = Math.floor((checkDate.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1;
                                                    break;
                                                }
                                            }

                                            const hasInfo = flowState || isPeriodDay;
                                            const isSelected = selectedDate === dateStr;

                                            const handleTap = () => {
                                                if (!hasInfo) {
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

                                                if (tracker.count >= 2 && flowState) {
                                                    // Double-tap on flow data → open delete confirmation
                                                    tracker.count = 0;
                                                    setDeleteFlowDate(dateStr);
                                                    return;
                                                }

                                                tracker.timer = setTimeout(() => {
                                                    // Single tap → toggle tooltip
                                                    if (tracker.count === 1) {
                                                        setSelectedDate(isSelected ? null : dateStr);
                                                    }
                                                    tracker.count = 0;
                                                }, 300);
                                            };

                                            return (
                                                <div className="relative w-full h-full flex items-center justify-center group">
                                                    <div
                                                        onClick={handleTap}
                                                        className={`w-[95%] h-[8vh] flex items-center justify-center text-xs md:text-sm font-medium transition-all hover:scale-105 border border-gray-primary/10 rounded-md ${hasInfo ? 'cursor-pointer' : 'cursor-default'}`}
                                                        style={{
                                                            backgroundColor: flowState ? `${flowState.color}` : undefined,
                                                            color: flowState ? flowState.textColor : undefined,
                                                            border: (flowState || isPeriodDay) ? '2px solid rgba(0,0,0,0.3)' : undefined,
                                                        }}
                                                    >
                                                        {date.getDate()}
                                                    </div>

                                                    {/* Tooltip - shows on hover OR when clicked */}
                                                    {hasInfo && (
                                                        <div className={`absolute bottom-full mb-2 bg-gray-900 text-white text-xs rounded-lg px-3 py-1.5 whitespace-nowrap z-10 pointer-events-auto transition-opacity items-center gap-2 ${isSelected ? 'flex opacity-100' : 'hidden group-hover:flex'
                                                            }`}>
                                                            {(flowState && isPeriodDay)
                                                                ? `Day ${periodDayNumber} with ${flowState.label} Flow`
                                                                : isPeriodDay
                                                                    ? `Day ${periodDayNumber}`
                                                                    : flowState
                                                                        ? `${flowState.label} Flow`
                                                                        : ''}

                                                            {/* Delete button for flow data (desktop hover) */}
                                                            {flowState && (
                                                                <button
                                                                    onClick={(e) => {
                                                                        e.stopPropagation();
                                                                        setDeleteFlowDate(dateStr);
                                                                    }}
                                                                    className="ml-1 p-0.5 rounded hover:bg-red-500/30 transition-colors"
                                                                    title="Delete flow data"
                                                                >
                                                                    <Trash2 className="h-3 w-3 text-red-400" />
                                                                </button>
                                                            )}

                                                            {/* Small arrow pointing down */}
                                                            <div className="absolute top-full left-1/2 -translate-x-1/2 -mt-px">
                                                                <div className="border-4 border-transparent border-t-gray-900" />
                                                            </div>
                                                        </div>
                                                    )}
                                                </div>
                                            );
                                        }
                                    }}
                                />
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
                                Past Periods
                            </CardTitle>
                        </CardHeader>
                        <CardContent>

                            {loadingPeriods ? (
                                <div className="flex items-center justify-center py-8">
                                    <video src="/Loader.webm" className="mx-auto w-12 h-12" autoPlay loop muted />
                                </div>
                            ) : (
                                <div className="space-y-3">
                                    {sortedPeriods.map((period) => {
                                        const start = new Date(period.startDate);
                                        const end = period.endDate ? new Date(period.endDate) : start;
                                        const length = Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1;

                                        return (
                                            <div
                                                key={period.id}
                                                className="flex justify-between items-center p-4 bg-linear-to-r from-pink-50 to-purple-50 rounded-xl border-2 border-pink-100 hover:shadow-md transition-all group"
                                            >
                                                <div>
                                                    <p className="font-semibold text-sm text-gray-800 flex items-center gap-1.5">
                                                        <span>{formatDate(period.startDate)}</span>
                                                        <ArrowRight className="h-3 w-3 text-gray-500 shrink-0 self-center" />
                                                        <span>{period.endDate ? formatDate(period.endDate) : "Ongoing"}</span>
                                                    </p>
                                                    <p className="text-xs text-gray-600 mt-1">
                                                        Duration: <span className="font-medium text-pink-600">{length} day{length > 1 ? "s" : ""}</span>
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
            <AlertDialog open={!!deleteFlowDate} onOpenChange={(open) => { if (!open) setDeleteFlowDate(null); }}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Delete Flow Data</AlertDialogTitle>
                        <AlertDialogDescription>
                            Are you sure you want to delete the flow data for{" "}
                            <span className="font-semibold">
                                {deleteFlowDate ? new Date(deleteFlowDate + "T00:00:00").toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : ""}
                            </span>? This action cannot be undone.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction
                            onClick={() => deleteFlowDate && deleteFlow(deleteFlowDate)}
                            className="bg-red-600 hover:bg-red-700 text-white"
                        >
                            Delete
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            {/* Period Delete Confirmation Dialog */}
            <AlertDialog open={!!deletePeriodId} onOpenChange={(open) => { if (!open) setDeletePeriodId(null); }}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Delete Period</AlertDialogTitle>
                        <AlertDialogDescription>
                            Are you sure you want to delete this period record? This action cannot be undone and may affect your cycle insights.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction
                            onClick={() => deletePeriodId && deletePeriod(deletePeriodId)}
                            className="bg-red-600 hover:bg-red-700 text-white"
                        >
                            Delete
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
}
