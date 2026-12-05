"use client";

import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Info } from "lucide-react";

type InfoTooltipProps = {
  label: string;
  text: string;
  align?: "left" | "right" | "center";
  placement?: "top" | "bottom";
};

export function InfoTooltip({
  label,
  text,
  align = "right",
  placement = "top",
}: InfoTooltipProps) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number } | null>(
    null,
  );
  const triggerRef = useRef<HTMLButtonElement>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!open) {
      setCoords(null);
      return;
    }

    const updatePosition = () => {
      const triggerEl = triggerRef.current;
      const tooltipEl = tooltipRef.current;
      if (!triggerEl || !tooltipEl) return;

      const triggerRect = triggerEl.getBoundingClientRect();
      const tooltipRect = tooltipEl.getBoundingClientRect();
      const margin = 12;
      const gap = 6;
      const vw = window.innerWidth;
      const vh = window.innerHeight;

      let left =
        align === "left"
          ? triggerRect.left
          : align === "center"
            ? triggerRect.left + triggerRect.width / 2 - tooltipRect.width / 2
            : triggerRect.right - tooltipRect.width;

      left = Math.max(
        margin,
        Math.min(left, vw - tooltipRect.width - margin),
      );

      const topAbove = triggerRect.top - tooltipRect.height - gap;
      const topBelow = triggerRect.bottom + gap;

      let top: number;
      if (placement === "bottom") {
        top =
          topBelow + tooltipRect.height <= vh - margin || topAbove < margin
            ? topBelow
            : topAbove;
      } else {
        top =
          topAbove >= margin || topBelow + tooltipRect.height > vh - margin
            ? topAbove
            : topBelow;
      }

      top = Math.max(margin, Math.min(top, vh - tooltipRect.height - margin));
      setCoords({ top, left });
    };

    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [open, align, placement, label, text]);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (triggerRef.current && target && !triggerRef.current.contains(target)) {
        setOpen(false);
      }
    };

    document.addEventListener("pointerdown", handlePointerDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
    };
  }, [open]);

  return (
    <div
      className="relative inline-flex items-center"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        ref={triggerRef}
        type="button"
        aria-label={label}
        onClick={() => setOpen((prev) => !prev)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        className="inline-flex items-center justify-center h-5 w-5 rounded-full text-gray-400 hover:text-primary hover:bg-pink-100/70 transition-colors cursor-pointer"
      >
        <Info className="h-3 w-3" />
      </button>

      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={tooltipRef}
            role="tooltip"
            style={
              coords
                ? { top: coords.top, left: coords.left }
                : { top: -9999, left: -9999, visibility: "hidden" }
            }
            className="fixed z-[100] w-60 max-w-[calc(100vw-24px)] rounded-xl border border-pink-100 bg-white p-3 text-xs text-gray-600 shadow-lg leading-relaxed pointer-events-none"
          >
            <p className="font-semibold text-primary mb-1">{label}</p>
            <p>{text}</p>
          </div>,
          document.body,
        )}
    </div>
  );
}
