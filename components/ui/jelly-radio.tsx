"use client";

import React, {
  forwardRef,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import {
  animate,
  motion,
  useMotionValue,
  useReducedMotion,
  useTransform,
} from "motion/react";

import "./jelly-radio.css";

export type JellyRadioItem =
  | string
  | {
      value: string;
      label: React.ReactNode;
      icon?: React.ReactNode;
      disabled?: boolean;
      chipColor?: string;
      activeColor?: string;
      textColor?: string;
      activeTextColor?: string;
      borderColor?: string;
      activeBorderColor?: string;
    };

export type JellyRadioProps = {
  items?: JellyRadioItem[];
  value?: string;
  defaultValue?: string;
  onChange?: (value: string, index: number) => void;
  chipColor?: string;
  activeColor?: string;
  textColor?: string;
  activeTextColor?: string;
  borderColor?: string;
  activeBorderColor?: string;
  size?: "sm" | "md" | "lg";
  gap?: number;
  radius?: number;
  swell?: number;
  barge?: number;
  shrink?: number;
  jelly?: number;
  bounce?: number;
  stagger?: number;
  stiffness?: number;
  fullWidth?: boolean;
  disabled?: boolean;
  ariaLabel?: string;
  className?: string;
};

const DEFAULT_ITEMS: JellyRadioItem[] = ["Off", "Low", "Medium", "High", "Max"];
const SIZES: Record<"sm" | "md" | "lg", [number, number, number]> = {
  sm: [36, 12, 12],
  md: [42, 13, 14],
  lg: [48, 14, 18],
};

const spring = (k: number, m: number, bounce: number) => ({
  type: "spring" as const,
  stiffness: k,
  damping: 2 * Math.sqrt(k * m) * (1 - bounce),
  mass: m,
});

type ChipProps = React.ComponentPropsWithoutRef<typeof motion.button> & {
  index: number;
  selectedIndex: number;
  push: number;
  rtl: boolean;
  instant: boolean;
  animSeq: number;
  reduce: boolean;
  swell: number;
  shrink: number;
  jelly: number;
  bounce: number;
  stagger: number;
  stiffness: number;
};

const Chip = forwardRef<HTMLButtonElement, ChipProps>(function Chip(
  {
    index,
    selectedIndex,
    push,
    rtl,
    instant,
    animSeq,
    reduce,
    swell,
    shrink,
    jelly,
    bounce,
    stagger,
    stiffness,
    children,
    style,
    ...rest
  },
  ref,
) {
  const x = useMotionValue(0);
  const sx = useMotionValue(1);
  const sy = useMotionValue(1);
  const transform = useTransform(
    () => `translateX(${x.get()}px) scale(${sx.get()}, ${sy.get()})`,
  );

  useLayoutEffect(() => {
    const hasSelection = selectedIndex >= 0;
    const on = index === selectedIndex;
    const far = hasSelection ? Math.abs(index - selectedIndex) : 0;
    const dir = hasSelection
      ? Math.sign(index - selectedIndex) * (rtl ? -1 : 1)
      : 0;
    const targetX = dir * push;
    const targetScale = !hasSelection ? 1 : on ? 1 + swell : 1 - shrink;

    if (instant || reduce) {
      x.jump(targetX);
      sx.jump(targetScale);
      sy.jump(targetScale);
      return;
    }

    const k = stiffness * (1 - 0.12 * Math.min(far, 3));
    const inFlight = x.isAnimating() || sx.isAnimating() || sy.isAnimating();
    const delay = inFlight ? 0 : (far * stagger) / 1000;

    const animX = animate(x, targetX, { ...spring(k, 0.9, bounce), delay });
    const animSx = animate(sx, targetScale, {
      ...spring(
        k * (1 + 0.24 * jelly),
        0.9 - 0.1 * jelly,
        Math.min(0.85, bounce + 0.3 * jelly),
      ),
      delay,
    });
    const animSy = animate(sy, targetScale, {
      ...spring(k * (1 - 0.14 * jelly), 0.9 + 0.05 * jelly, bounce),
      delay: delay + 0.05 * jelly,
    });

    return () => {
      animX.stop();
      animSx.stop();
      animSy.stop();
    };
  }, [
    index,
    selectedIndex,
    push,
    rtl,
    instant,
    animSeq,
    reduce,
    swell,
    shrink,
    jelly,
    bounce,
    stagger,
    stiffness,
    x,
    sx,
    sy,
  ]);

  return (
    <motion.button ref={ref} style={{ transform, ...style }} {...rest}>
      {children}
    </motion.button>
  );
});

export default function JellyRadio({
  items = DEFAULT_ITEMS,
  value,
  defaultValue,
  onChange,
  chipColor = "#27272a",
  activeColor = "#f5f5f5",
  textColor = "#f5f5f5",
  activeTextColor = "#18181b",
  borderColor = "transparent",
  activeBorderColor = "transparent",
  size = "md",
  gap = 8,
  radius = 18,
  swell = 0.2,
  barge = 6,
  shrink = 0.05,
  jelly = 1,
  bounce = 0.25,
  stagger = 22,
  stiffness = 580,
  fullWidth = false,
  disabled = false,
  ariaLabel = "Options",
  className = "",
}: JellyRadioProps) {
  const list = items.map((it) =>
    typeof it === "string" ? { value: it, label: it } : it,
  );
  const [inner, setInner] = useState<string | undefined>(
    () => defaultValue ?? list[0]?.value,
  );
  const current = value !== undefined ? value : inner;
  const at = list.findIndex((it) => it.value === current);

  const reduce = !!useReducedMotion();
  const groupRef = useRef<HTMLDivElement>(null);
  const chipRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const pendingAnimateRef = useRef(false);
  const prevAtRef = useRef(at);

  const [layout, setLayout] = useState<{
    push: number;
    rtl: boolean;
    instant: boolean;
    seq: number;
  }>({
    push: 0,
    rtl: false,
    instant: true,
    seq: 0,
  });

  const [h, font, px] = SIZES[size] ?? SIZES.md;
  const itemsKey = list.map((it) => it.value).join("|");

  const measureAndSettle = useCallback(
    (selectedIdx: number, instant: boolean) => {
      const group = groupRef.current;
      if (!group) return;

      const widths = list.map((_, idx) => chipRefs.current[idx]?.offsetWidth ?? 0);
      const chipH = chipRefs.current[0]?.offsetHeight ?? h;
      const maxW = Math.max(0, ...widths);

      const padX = Math.ceil((maxW * swell * 1.3) / 2 + barge) + 2;
      const padY = Math.ceil((chipH * swell) / 2) + 2;
      group.style.setProperty("--jr-pad-x", `${padX}px`);
      group.style.setProperty("--jr-pad-y", `${padY}px`);

      const rtl = getComputedStyle(group).direction === "rtl";
      const selectedW = selectedIdx >= 0 ? (widths[selectedIdx] ?? 0) : 0;
      const push =
        selectedIdx >= 0
          ? Math.min((selectedW * swell) / 2 + barge, padX - 2)
          : 0;

      setLayout((prev) => ({
        push,
        rtl,
        instant,
        seq: prev.seq + 1,
      }));
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [itemsKey, h, swell, barge],
  );

  useLayoutEffect(() => {
    const settleInstant = () => {
      measureAndSettle(at, true);
    };
    settleInstant();

    const observer = new ResizeObserver(settleInstant);
    if (groupRef.current) observer.observe(groupRef.current);
    document.fonts?.ready.then(settleInstant);
    return () => observer.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [itemsKey, size, gap, swell, barge, shrink, fullWidth]);

  useEffect(() => {
    if (prevAtRef.current === at) return;
    prevAtRef.current = at;
    const instant = !pendingAnimateRef.current;
    pendingAnimateRef.current = false;
    measureAndSettle(at, instant);
  }, [at, measureAndSettle]);

  const commit = (i: number, instant: boolean) => {
    if (disabled || i === at || !list[i] || list[i].disabled) return;
    pendingAnimateRef.current = !instant;
    if (value === undefined) setInner(list[i].value);
    onChange?.(list[i].value, i);
  };

  const stepFrom = (i: number, dir: number) => {
    const n = list.length;
    let j = i;
    for (let tries = 0; tries < n; tries++) {
      j = (j + dir + n) % n;
      if (!list[j].disabled) return j;
    }
    return i;
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, i: number) => {
    let next: number | null = null;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") next = stepFrom(i, 1);
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp")
      next = stepFrom(i, -1);
    else if (e.key === "Home") next = stepFrom(-1, 1);
    else if (e.key === "End") next = stepFrom(list.length, -1);
    else if (e.key === " " || e.key === "Enter") next = i;
    if (next === null) return;
    e.preventDefault();
    commit(next, true);
    chipRefs.current[next]?.focus();
  };

  return (
    <div
      ref={groupRef}
      role="radiogroup"
      aria-label={ariaLabel}
      data-disabled={disabled ? "" : undefined}
      className={`jelly-radio${fullWidth ? " jelly-radio--full" : ""}${className ? ` ${className}` : ""}`}
      style={
        {
          "--jr-chip": chipColor,
          "--jr-active": activeColor,
          "--jr-text": textColor,
          "--jr-active-text": activeTextColor,
          "--jr-border": borderColor,
          "--jr-active-border": activeBorderColor,
          "--jr-gap": `${gap}px`,
          "--jr-radius": `${radius}px`,
          "--jr-h": `${h}px`,
          "--jr-font": `${font}px`,
          "--jr-px": `${px}px`,
        } as React.CSSProperties
      }
    >
      {list.map((it, i) => {
        const isOn = i === at;
        const tabIdx = at >= 0 ? (isOn ? 0 : -1) : i === 0 ? 0 : -1;
        const itemStyle: React.CSSProperties = {};
        if (it.chipColor)
          (itemStyle as Record<string, string>)["--jr-chip-bg"] = it.chipColor;
        if (it.activeColor)
          (itemStyle as Record<string, string>)["--jr-chip-active"] =
            it.activeColor;
        if (it.textColor)
          (itemStyle as Record<string, string>)["--jr-chip-text"] =
            it.textColor;
        if (it.activeTextColor)
          (itemStyle as Record<string, string>)["--jr-chip-active-text"] =
            it.activeTextColor;
        if (it.borderColor)
          (itemStyle as Record<string, string>)["--jr-chip-border"] =
            it.borderColor;
        if (it.activeBorderColor)
          (itemStyle as Record<string, string>)["--jr-chip-active-border"] =
            it.activeBorderColor;

        return (
          <Chip
            key={it.value}
            index={i}
            selectedIndex={at}
            push={layout.push}
            rtl={layout.rtl}
            instant={layout.instant}
            animSeq={layout.seq}
            reduce={reduce}
            swell={swell}
            shrink={shrink}
            jelly={jelly}
            bounce={bounce}
            stagger={stagger}
            stiffness={stiffness}
            ref={(el) => {
              chipRefs.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={isOn}
            tabIndex={tabIdx}
            disabled={disabled || !!it.disabled}
            className="jelly-radio__chip"
            data-on={isOn ? "true" : "false"}
            style={itemStyle}
            onClick={(e) => commit(i, e.detail === 0)}
            onKeyDown={(e) => onKeyDown(e, i)}
          >
            <span className="jelly-radio__skin">
              {it.icon ? (
                <span className="jelly-radio__icon">{it.icon}</span>
              ) : null}
              <span className="jelly-radio__label">{it.label}</span>
            </span>
          </Chip>
        );
      })}
    </div>
  );
}
