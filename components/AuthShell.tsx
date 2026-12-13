"use client";

import type { MouseEvent, ReactNode } from "react";
import { useSyncExternalStore } from "react";
import Image from "next/image";
import Link from "next/link";
import { AuroraText } from "@/components/ui/aurora-text";
import { TypewriterEffectSmooth } from "@/components/ui/typewriter-effect";

export const emptyAuthSubscribe = () => () => {};
const getDayIndex = () => new Date().getDay();

// 0 = Sunday (V) -> 6 = Saturday (R)
const DAY_COLORS = [
  "#c4b5fd", // Sunday: Violet
  "#a5b4fc", // Monday: Indigo
  "#93c5fd", // Tuesday: Blue
  "#86efac", // Wednesday: Green
  "#fde047", // Thursday: Yellow
  "#fdba74", // Friday: Orange
  "#fca5a5", // Saturday: Red
] as const;

const BRAND_WORDS = [
  {
    text: "Terriva",
    className: "text-cyan-700 text-5xl",
  },
];

export const authHoverHandlers = {
  primaryEnter: (e: MouseEvent<HTMLButtonElement>) => {
    e.currentTarget.style.boxShadow = "8px 8px 2px rgb(0, 0, 0)";
  },
  primaryLeave: (e: MouseEvent<HTMLButtonElement>) => {
    e.currentTarget.style.boxShadow = "2px 2px 1px rgb(0, 0, 0)";
  },
  secondaryEnter: (e: MouseEvent<HTMLButtonElement>) => {
    e.currentTarget.style.boxShadow = "8px 8px 2px rgb(0, 0, 0)";
  },
  secondaryLeave: (e: MouseEvent<HTMLButtonElement>) => {
    e.currentTarget.style.boxShadow = "4px 4px 2px rgb(0, 0, 0)";
  },
};

export default function AuthShell({
  headingPrefix,
  children,
}: {
  headingPrefix?: string;
  children: ReactNode;
}) {
  const dayIndex = useSyncExternalStore(
    emptyAuthSubscribe,
    getDayIndex,
    () => 0,
  );
  const activeColor = DAY_COLORS[dayIndex] ?? DAY_COLORS[0];

  return (
    <div className="flex min-h-screen w-full items-center justify-center bg-background">
      <div className="flex w-full">
        {/* Left VIBGYOR solid-color panel */}
        <div
          className="hidden h-screen overflow-hidden md:flex md:w-2/5 lg:w-3/5 items-center justify-center p-10 transition-colors duration-500"
          style={{ backgroundColor: activeColor }}
          aria-hidden="true"
        >
          <p className="text-[5.5vw] lg:text-[6.5vw] leading-[0.88] font-bold text-primary tracking-tighter uppercase mix-blend-darken select-none">
            Clarity{" "}
            <span className="italic font-serif font-light ml-[3vw] block">
              <AuroraText colors={["#004D4D", "#66B2B2"]}>
                Every&nbsp;
              </AuroraText>
            </span>
            Month
          </p>
        </div>

        {/* Right auth panel */}
        <div className="w-full flex items-center justify-center overflow-hidden bg-background p-8 md:w-3/5 lg:w-2/5 sm:p-16">
          <div className="space-y-4 pb-8 bg-background w-full max-w-md">
            <header className="text-center justify-center">
              <Link href="/">
                <div
                  className="mb-6 inline-flex h-18 w-18 items-center justify-center rounded-xl z-10"
                  style={{
                    background: "#ffffff",
                    border: "1px solid #2a2a2a",
                    boxShadow: "4px 4px 1px rgb(0, 0, 0)",
                  }}
                >
                  <Image
                    src="/Terriva.png"
                    alt="Terriva Logo"
                    width={72}
                    height={72}
                  />
                </div>
              </Link>
              <h1 className="text-2xl font-bold text-action">
                {headingPrefix}
                <TypewriterEffectSmooth
                  words={BRAND_WORDS}
                  className="flex justify-center"
                />
              </h1>
            </header>

            {children}
          </div>
        </div>
      </div>
    </div>
  );
}
