"use client";

import React, { useState } from "react";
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

  const alignClass =
    align === "left"
      ? "left-0"
      : align === "center"
        ? "left-1/2 -translate-x-1/2"
        : "right-0";

  const placementClass =
    placement === "bottom" ? "top-full mt-1.5" : "bottom-full mb-1.5";

  return (
    <div
      className="relative inline-flex items-center"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        aria-label={label}
        onClick={() => setOpen((prev) => !prev)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        className="inline-flex items-center justify-center h-5 w-5 rounded-full text-gray-400 hover:text-primary hover:bg-pink-100/70 transition-colors cursor-pointer"
      >
        <Info className="h-3 w-3" />
      </button>

      {open && (
        <div
          role="tooltip"
          className={`absolute ${placementClass} w-60 rounded-xl border border-pink-100 bg-white p-3 text-xs text-gray-600 shadow-lg z-50 leading-relaxed ${alignClass}`}
        >
          <p className="font-semibold text-primary mb-1">{label}</p>
          <p>{text}</p>
        </div>
      )}
    </div>
  );
}
