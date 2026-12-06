"use client";
import React from "react";
import { cn } from "@/lib/utils";

interface AnimatedCircularProgressBarProps {
  max?: number;
  min?: number;
  value: number;
  gaugePrimaryColor: string;
  gaugeSecondaryColor: string;
  className?: string;
  children?: React.ReactNode;
}

function AnimatedCircularProgressBar({
  max = 100,
  min = 0,
  value = 0,
  gaugePrimaryColor,
  gaugeSecondaryColor,
  className,
  children,
}: AnimatedCircularProgressBarProps) {
  const circumference = 2 * Math.PI * 45;
  const span = Math.max(1, max - min);
  const currentPercent = Math.min(
    100,
    Math.max(0, Math.round(((value - min) / span) * 100)),
  );
  const dashOffset = circumference * (1 - currentPercent / 100);

  return (
    <div
      className={cn("relative size-32 text-lg font-semibold", className)}
      style={{ transform: "translateZ(0)" }}
    >
      <svg
        fill="none"
        className="size-full"
        viewBox="0 0 100 100"
      >
        <circle
          cx="50"
          cy="50"
          r="45"
          strokeWidth="5.5"
          stroke={gaugeSecondaryColor}
          fill="none"
        />
        {currentPercent > 0 && (
          <circle
            cx="50"
            cy="50"
            r="45"
            strokeWidth="5.5"
            stroke={gaugePrimaryColor}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            style={{
              transform: "rotate(-90deg)",
              transformBox: "view-box",
              transformOrigin: "50% 50%",
              transition:
                "stroke-dashoffset 1s ease, stroke 0.4s ease",
            }}
          />
        )}
      </svg>
      <div className="absolute inset-0 flex items-center justify-center px-4">
        {children}
      </div>
    </div>
  );
}

export default function CircularProgressBar({
  currentDay,
  periodLength,
  cycleLength,
}: {
  currentDay: number;
  periodLength: number;
  cycleLength: number;
}) {
  const safeCycle = Math.max(15, cycleLength);
  const safePeriod = Math.max(1, Math.min(safeCycle, periodLength));
  const mensesEnd = safePeriod;
  const ovulationDay = Math.max(1, safeCycle - 14);
  const ovulationStart = Math.max(1, ovulationDay - 1);
  const ovulationEnd = Math.min(safeCycle, ovulationDay + 1);
  const follicularLength = Math.max(ovulationStart - mensesEnd - 1, 0);

  const cyclePhases = [
    {
      name: "Menses",
      days: Array.from({ length: safePeriod }, (_, i) => i + 1),
      color: "rgb(239 68 68)",
    },
    {
      name: "Follicular",
      days: Array.from(
        { length: follicularLength },
        (_, i) => i + 1 + mensesEnd,
      ),
      color: "rgb(236 72 153)",
    },
    {
      name: "Ovulation",
      days: [ovulationStart, ovulationDay, ovulationEnd],
      color: "rgb(168 85 247)",
    },
    {
      name: "Luteal",
      days: Array.from(
        { length: Math.max(0, safeCycle - ovulationEnd) },
        (_, i) => i + 1 + ovulationEnd,
      ),
      color: "rgb(79 70 229)",
    },
  ];

  function getPhaseInfo(day: number) {
    const phase = cyclePhases.find((p) => p.days.includes(day));
    return phase || cyclePhases[0];
  }

  const safeDay = Math.max(1, currentDay);
  const cycleDay = safeDay <= safeCycle ? safeDay : safeCycle;
  const daysLate = safeDay > safeCycle ? safeDay - safeCycle : 0;
  const phaseInfo = getPhaseInfo(cycleDay);
  const isLate = safeDay > safeCycle;

  return (
    <div className="flex items-center justify-center py-2">
      <div className="w-full">
        <div className="flex justify-center mb-2">
          <AnimatedCircularProgressBar
            max={safeCycle}
            value={cycleDay}
            gaugePrimaryColor={isLate ? "rgb(239 68 68)" : phaseInfo.color}
            gaugeSecondaryColor="rgba(0, 0, 0, 0.08)"
            className="size-50"
          >
            <div className="text-center">
              {isLate ? (
                <>
                  <div className="text-sm font-bold text-red-500">
                    Expected Period
                  </div>
                  <div className="text-3xl font-bold text-gray-800 mt-1.5">
                    {daysLate} {daysLate === 1 ? "day" : "days"}
                  </div>
                  <div className="text-xs text-red-400 mt-0.5">late</div>
                </>
              ) : (
                <>
                  <div
                    className="text-base font-semibold"
                    style={{ color: phaseInfo.color }}
                  >
                    {phaseInfo.name} Phase
                  </div>
                  <div className="text-4xl font-bold text-gray-800 mt-0.5">
                    Day {safeDay}
                  </div>
                  <div className="text-xs text-gray-500 mt-1">
                    of {safeCycle} days
                  </div>
                </>
              )}
            </div>
          </AnimatedCircularProgressBar>
        </div>
      </div>
    </div>
  );
}
