"use client";

import React, { useEffect, useRef } from "react";
import Link from "next/link";
import Image from "next/image";
import { motion, useScroll, useTransform, MotionValue } from "framer-motion";
import { ArrowDown, Activity, Calendar, Brain, Shield } from "lucide-react";
import { AuroraText } from "@/components/ui/aurora-text";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { Session } from "next-auth";
import {
  PreviewCard,
  PreviewCardPanel,
  PreviewCardTrigger,
} from "@/components/animate-ui/components/base/preview-card";
import type { SerializedCycleInsight, SerializedPeriod } from "@/lib/userData";
import { HOME_FAQS } from "@/lib/seo";
import {
  fetchAllUserDataInParallel,
  getCachedCycleData,
  redirectToLoginOnExpiredSession,
  setCachedCycleData,
  shouldRevalidateCache,
} from "@/lib/clientCache";

const features = [
  {
    id: 1,
    title: "Effortless Tracking",
    subtitle: "CYCLE",
    description: "Your central hub to log your data instantly.",
    color: "bg-teal-500", // Teal
    icon: Calendar,
  },
  {
    id: 2,
    title: "Personalized Insights",
    subtitle: "INSIGHTS",
    description:
      "Know your cycle better with predictions & personalized insights.",
    color: "bg-[#FF6F79]", // Coral
    icon: Activity,
  },
  {
    id: 3,
    title: "Your Assistant",
    subtitle: "ASSISTANT",
    description:
      "Get answers to all your period-related questions with Terriva.",
    color: "bg-pink-500", // Pink
    icon: Brain,
  },
  {
    id: 4,
    title: "Secured Privacy",
    subtitle: "PRIVACY",
    description: "Secure login that keeps your cycle info only yours.",
    color: "bg-[#6C63FF]", // Indigo
    icon: Shield,
  },
];

type HomeClientProps = {
  initialSession: Session | null;
  initialInsights?: SerializedCycleInsight;
  initialPeriods?: SerializedPeriod[];
};

export default function HomeClient({
  initialSession,
  initialInsights,
  initialPeriods,
}: HomeClientProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  const { data: clientSession, status } = useSession();
  const session = status === "loading" ? initialSession : clientSession;
  const router = useRouter();

  const [insights, setInsights] = React.useState<SerializedCycleInsight>(
    initialInsights ?? null,
  );
  const [loadingInsights, setLoadingInsights] = React.useState(false);
  const [periods, setPeriods] = React.useState<SerializedPeriod[]>(
    initialPeriods ?? [],
  );
  const [mounted, setMounted] = React.useState(false);
  const [isCheckingRedirect, setIsCheckingRedirect] = React.useState(true);

  React.useEffect(() => {
    setMounted(true);
    if (typeof window !== "undefined") {
      const alreadyRedirected =
        sessionStorage.getItem("terriva_home_redirect_done") === "true";
      if (alreadyRedirected) {
        setIsCheckingRedirect(false);
      }
    }
  }, []);

  useEffect(() => {
    if (status === "loading" && initialSession === undefined) return;

    if (!session) {
      setIsCheckingRedirect(false);
      return;
    }

    if (session.user?.id && (initialInsights !== undefined || initialPeriods !== undefined)) {
      setCachedCycleData(session.user.id, {
        ...(initialInsights !== undefined ? { insights: initialInsights } : {}),
        ...(initialPeriods !== undefined ? { periods: initialPeriods } : {}),
      });
    }

    const isRedirectDone =
      typeof window !== "undefined" &&
      sessionStorage.getItem("terriva_home_redirect_done") === "true";

    if (isRedirectDone) {
      setIsCheckingRedirect(false);
    } else {
      sessionStorage.setItem("terriva_home_redirect_done", "true");
      router.replace("/dashboard");
      return;
    }

    // If data was preloaded on the server, sync into the 10-minute browser cache
    if (initialInsights !== undefined && initialPeriods !== undefined) {
      if (session.user?.id) {
        setCachedCycleData(session.user.id, {
          insights: initialInsights,
          periods: initialPeriods,
        });
      }
      return;
    }

    const userId = session.user?.id;
    const cached = getCachedCycleData(userId);
    if (cached?.insights !== undefined && cached?.periods !== undefined) {
      setInsights(cached.insights);
      setPeriods(cached.periods);
      if (!shouldRevalidateCache(cached)) {
        return;
      }
    }

    const loadData = async () => {
      if (!cached?.insights && !cached?.periods) {
        setLoadingInsights(true);
      }

      try {
        if (userId) {
          const fetched = await fetchAllUserDataInParallel(userId, {
            includePeriods: true,
            includeFlows: true,
            includeInsights: true,
            includePreferences: true,
            includePasskeyCheck: true,
          });
          if (fetched.unauthorized) {
            redirectToLoginOnExpiredSession(router);
            return;
          }
          if (fetched.insights !== undefined) setInsights(fetched.insights);
          if (fetched.periods !== undefined) setPeriods(fetched.periods);
          return;
        }

        const [insRes, perRes] = await Promise.all([
          fetch("/api/insights"),
          fetch("/api/periods"),
        ]);

        if (insRes.ok) {
          const insightsData = await insRes.json();
          setInsights(insightsData);
        }
        if (perRes.ok) {
          const periodsData = await perRes.json();
          setPeriods(periodsData);
        }
      } catch {
        setInsights(null);
      } finally {
        setLoadingInsights(false);
      }
    };

    void loadData();
  }, [
    session,
    status,
    router,
    initialSession,
    initialInsights,
    initialPeriods,
  ]);

  if (mounted && isCheckingRedirect && session) {
    return (
      <div className="flex h-screen items-center justify-center">
        <video
          src="/Loader.webm"
          className="mx-auto w-16 h-16"
          autoPlay
          loop
          muted
        />
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className="relative bg-background text-foreground font-sans selection:bg-primary selection:text-white"
    >
      <HeroSection
        insights={insights}
        session={session}
        loadingInsights={loadingInsights}
        periods={periods}
      />
      <ScrollCarouselSection />
      <OverviewAndFaqSection />
      <FooterSection />
    </div>
  );
}
const emptySubscribe = () => () => {};
const getTodayTimestamp = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};

function HeroSection({
  insights,
  session,
  loadingInsights,
  periods,
}: {
  insights: SerializedCycleInsight;
  session: Session | null;
  loadingInsights: boolean;
  periods: SerializedPeriod[];
}) {
  function daysUntilNext(targetDate?: string | Date | null) {
    if (!targetDate) return null;

    const today = new Date();
    const next = new Date(targetDate);

    today.setHours(0, 0, 0, 0);
    next.setHours(0, 0, 0, 0);

    return Math.floor(
      (next.getTime() - today.getTime()) / (1000 * 60 * 60 * 24),
    );
  }
  function getActivePeriod(periodsList: SerializedPeriod[]) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    return periodsList.find((p) => {
      const start = new Date(p.startDate);
      start.setHours(0, 0, 0, 0);

      if (p.endDate) return false; // ended periods not active

      return start <= today;
    });
  }

  function getLastPeriod(periodsList: SerializedPeriod[]) {
    if (!periodsList || periodsList.length === 0) return null;

    return [...periodsList].sort(
      (a, b) =>
        new Date(b.startDate).getTime() - new Date(a.startDate).getTime(),
    )[0];
  }
  function formatDate(date?: string | Date | null) {
    if (!date) return "";

    return new Date(date).toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  }

  // --- Scroll parallax ---
  const { scrollY } = useScroll();
  const y = useTransform(scrollY, [0, 1000], [0, 920]);
  const todayTs = React.useSyncExternalStore(
    emptySubscribe,
    getTodayTimestamp,
    () => 0,
  );

  return (
    <section className="relative z-10 h-screen w-full flex flex-col justify-between p-4 border-b border-primary/10">
      <nav className="flex flex-col md:flex-row justify-between items-start uppercase tracking-widest text-sm md:text-md font-bold text-gray-primary/80">
        <div>Terriva by SkyBee</div>
        <div className="text-xs md:text-sm tracking-[0.3em] text-black italic">
          {session && periods.length > 0
            ? `Last period • ${formatDate(getLastPeriod(periods)?.startDate)}`
            : todayTs > 0
              ? formatDate(new Date(todayTs))
              : ""}
        </div>
      </nav>

      <div className="mt-auto mb-[6svh] md:mb-[4svh] mr-2 md:mr-6">
        <h1 className="text-[21vw] md:text-[15vw] leading-[0.85] font-bold text-primary tracking-tighter uppercase mix-blend-darken pb-[8svh] md:pb-0">
          Clarity{" "}
          <span className="italic font-serif font-light ml-[9vw]">
            <AuroraText colors={["#004D4D", "#66B2B2"]}>Every&nbsp;</AuroraText>
          </span>{" "}
          Month
        </h1>
        <div className="flex flex-col md:flex-row justify-between items-end border-t border-primary/30 py-[4svh] ">
          <p className="max-w-md text-xl text-gray-primary leading-relaxed">
            {session
              ? insights
                ? (() => {
                    const active = getActivePeriod(periods || []);

                    // ⭐ ACTIVE PERIOD — highest priority
                    if (active) {
                      const start = new Date(active.startDate);
                      const today = new Date();
                      start.setHours(0, 0, 0, 0);
                      today.setHours(0, 0, 0, 0);

                      const day =
                        Math.floor(
                          (today.getTime() - start.getTime()) /
                            (1000 * 60 * 60 * 24),
                        ) + 1;

                      return `Day ${day} of your period`;
                    }

                    // ⭐ OTHERWISE → prediction
                    const days = daysUntilNext(insights.nextPeriodDate);

                    if (days === null) return "Keep tracking for predictions";

                    if (days < 0) return "Your period may be late";

                    if (days === 0) return "Your period may start today";

                    if (days === 1) return "Next period in 1 day";

                    return `Next period in ${days} days`;
                  })()
                : loadingInsights
                  ? "Loading your cycle insights…"
                  : "Track more cycles to unlock predictions"
              : "Your Insights, Only Yours."}
            <br />
            <span className="opacity-85 text-sm">Scroll to sync.</span>
          </p>
          <div className="animate-bounce mr-2">
            <ArrowDown className="w-7 h-7 text-primary" />
          </div>
        </div>
      </div>

      <motion.div
        style={{ y }}
        className=" absolute -z-1 top-[8svh] md:right-8 pointer-events-none"
      >
        <Image
          src="/Terriva.png"
          alt="Terriva Logo"
          width={512}
          height={512}
          priority={false}
          draggable={false}
        />
      </motion.div>
    </section>
  );
}

function ScrollCarouselSection() {
  const targetRef = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({
    target: targetRef,
    offset: ["start start", "end end"],
  });

  const totalSlides = features.length;

  return (
    <section ref={targetRef} className="relative h-[400svh] z-20">
      <div className="sticky top-0 h-screen w-full overflow-hidden flex flex-col justify-center">
        <SidebarUI
          scrollYProgress={scrollYProgress}
          totalSlides={totalSlides}
        />

        {/* --- CENTER SPLIT LAYOUT --- */}
        <div className="relative w-full h-full flex items-center justify-center">
          {features.map((feature, index) => (
            <CarouselSlide
              key={feature.id}
              feature={feature}
              index={index}
              totalSlides={totalSlides}
              scrollYProgress={scrollYProgress}
            />
          ))}
        </div>
      </div>
    </section>
  );
}

function SidebarUI({
  scrollYProgress,
  totalSlides,
}: {
  scrollYProgress: MotionValue<number>;
  totalSlides: number;
}) {
  const activeIndex = useTransform(scrollYProgress, (value) => {
    const step = 1 / totalSlides;
    return Math.min(Math.floor(value / step), totalSlides - 1);
  });

  return (
    <div className="absolute inset-0 pointer-events-none px-6 md:px-12 flex justify-between items-center z-30">
      <div className="h-full flex flex-col justify-center">
        <div className="overflow-hidden h-16rem flex items-end">
          <FeatureCounter activeIndex={activeIndex} />
        </div>
      </div>
    </div>
  );
}

function FeatureCounter({ activeIndex }: { activeIndex: MotionValue<number> }) {
  const [current, setCurrent] = React.useState(0);
  React.useEffect(
    () => activeIndex.on("change", (v) => setCurrent(v)),
    [activeIndex],
  );

  return (
    <div className="flex items-baseline mix-blend-multiply opacity-20 md:opacity-100">
      <span className="text-[12rem] leading-none font-bold text-primary tabular-nums tracking-tighter">
        0{current + 1}
      </span>
    </div>
  );
}

function CarouselSlide({
  feature,
  index,
  totalSlides,
  scrollYProgress,
}: {
  feature: (typeof features)[number];
  index: number;
  totalSlides: number;
  scrollYProgress: MotionValue<number>;
}) {
  const step = 1 / totalSlides;
  const start = index * step;
  const end = start + step;

  // Controls opacity: Fade in, stay, fade out
  const opacity = useTransform(
    scrollYProgress,
    [start - 0.05, start + 0.05, end - 0.05, end],
    [0, 1, 1, 0],
  );

  // Controls movement: The text slides up slightly while visible
  const y = useTransform(scrollYProgress, [start, end], ["150px", "100px"]);

  const Icon = feature.icon;

  return (
    <motion.div
      style={{ opacity }}
      className="absolute inset-0 w-full h-full flex items-center justify-center pointer-events-none"
    >
      <div className="w-full h-full flex flex-col md:flex-row items-center">
        {/* LEFT */}
        <div
          className={`w-full md:w-1/2 h-full ${feature.color} flex items-center justify-center relative overflow-hidden`}
        >
          <Icon className="absolute w-[80%] h-[80%] text-white opacity-20 -rotate-15 stroke-[0.5px]" />

          <motion.div style={{ y }} className="relative z-10 text-white">
            <h3 className="text-[3rem] lg:text-[6rem] font-bold leading-none tracking-tighter opacity-90 mix-blend-overlay">
              {feature.subtitle}
            </h3>
          </motion.div>
        </div>

        {/* RIGHT */}
        <div className="w-full md:w-1/2 h-full flex flex-col justify-center px-12 md:px-24 pointer-events-auto bg-background/50 backdrop-blur-sm">
          <h2 className="text-2xl lg:text-6xl font-bold text-primary mb-6 uppercase leading-[0.9]">
            {feature.title}
          </h2>
          <p className="text-sm lg:text-xl text-gray-primary mb-12 max-w-md leading-relaxed">
            {feature.description}
          </p>
        </div>
      </div>
    </motion.div>
  );
}

function OverviewAndFaqSection() {
  return (
    <section
      aria-labelledby="terriva-faq-heading"
      className="relative z-20 border-t border-primary/15 bg-background px-6 py-20 md:px-12 lg:px-24"
    >
      <div className="mx-auto max-w-5xl space-y-12">
        <div className="space-y-4">
          <p className="text-xs font-bold uppercase tracking-[0.25em] text-primary/70">
            Privacy-First Menstrual Health
          </p>
          <h2
            id="terriva-faq-heading"
            className="text-3xl font-bold tracking-tight text-primary md:text-5xl"
          >
            Built for clarity, encrypted for peace of mind
          </h2>
          <p className="max-w-3xl text-base leading-relaxed text-gray-primary md:text-lg">
            Terriva helps you track periods and daily flow, estimate upcoming
            cycles and fertility windows, and ask cycle questions with Your
            Assistant—while keeping personal profile fields encrypted with
            AES-256-GCM and optionally protected behind a WebAuthn Passkey Lock.
          </p>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          {HOME_FAQS.map((item) => (
            <article
              key={item.question}
              className="rounded-2xl border border-primary/15 bg-card/80 p-6 shadow-xs"
            >
              <h3 className="text-lg font-bold text-primary">
                {item.question}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-gray-primary">
                {item.answer}
              </p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

function FooterSection() {
  const { data: session } = useSession();
  return (
    <section className="h-[60svh] bg-primary flex flex-col items-center justify-center text-center p-12">
      <PreviewCard>
        <PreviewCardTrigger
          render={
            <Link
              className="text-white leading-none uppercase mb-8 text-[8vw] font-bold text-shadow-lg"
              href="https://terriva.vercel.app"
            >
              Terriva
            </Link>
          }
        />

        <PreviewCardPanel className="w-[70vw] md:w-[40vw]  bg-background rounded-lg shadow-lg">
          <div className="flex gap-2">
            <Image
              className="w-12 h-12 rounded-full overflow-hidden border"
              width={48}
              height={48}
              src="/SkyBee.svg"
              alt="SkyBee"
            />
            <div className="flex flex-col gap-2">
              <div>
                <div className="font-bold">Terriva</div>
                <div className="text-xs text-muted-foreground">
                  A SkyBee&apos;s Creation
                </div>
              </div>
              <div className="text-sm text-gray-700">
                Building useful tools for a better digital life.
              </div>
              <div className="flex">
                <Link
                  href="mailto:skybee.hq@gmail.com"
                  className="px-4 py-2 bg-primary text-white rounded-full text-sm hover:scale-105 transition-transform"
                >
                  Mail Us
                </Link>
              </div>
            </div>
          </div>
        </PreviewCardPanel>
      </PreviewCard>
      <div className="flex gap-4 lg:flex-row flex-col items-center">
        <Link
          href={session ? "/insights?tab=clarity" : "/login"}
          className="py-4 w-[32vw] lg:w-[12vw] 
             border border-white/20 text-white font-bold rounded-full hover:bg-white/10 
             md:text-lg"
        >
          {session ? "Get Clarity" : "Unlock Clarity"}
        </Link>

        <Link href="https://instagram.com/weareskybee" className="heart-btn">
          <span aria-hidden="true"></span>
          <span className="text-sm w-[24vw] lg:w-[8vw] my-2">Follow Us</span>
        </Link>
        <div className="text-white"></div>
      </div>
    </section>
  );
}
