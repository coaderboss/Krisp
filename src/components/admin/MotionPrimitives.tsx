"use client";

import { useState, useEffect } from "react";
import { motion, LayoutGroup } from "framer-motion";

/**
 * Smooth ease-out cubic animated numeric counter for KPI metrics.
 */
export function AnimatedCounter({ value, durationMs = 550 }: { value: number; durationMs?: number }) {
  const [display, setDisplay] = useState<number>(value);

  useEffect(() => {
    const startVal = display;
    const targetVal = value;
    if (startVal === targetVal) return;

    let rafId = 0;
    const startTime = performance.now();

    const step = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(Math.round(startVal + (targetVal - startVal) * eased));
      if (progress < 1) {
        rafId = requestAnimationFrame(step);
      }
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
    // Intentionally omit `display` so animation starts from latest rendered integer when `value` updates
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, durationMs]);

  return <span>{display.toLocaleString()}</span>;
}

/**
 * Crisp animated SVG progress ring for live storage / SMTP quota / telemetry visualization.
 */
export function RadialProgressRing({
  percentage,
  size = 48,
  strokeWidth = 4.5,
  strokeColor = "#2563EB",
  trackColor = "#E2E8F0",
  label,
}: {
  percentage: number;
  size?: number;
  strokeWidth?: number;
  strokeColor?: string;
  trackColor?: string;
  label?: string;
}) {
  const clamped = Math.min(100, Math.max(0, percentage));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (clamped / 100) * circumference;

  return (
    <div className="relative inline-flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={trackColor}
          strokeWidth={strokeWidth}
        />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={strokeColor}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          initial={{ strokeDashoffset: circumference }}
          animate={{ strokeDashoffset: dashOffset }}
          transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
        />
      </svg>
      <span className="absolute text-[10px] font-black text-slate-800">{label ?? `${Math.round(clamped)}%`}</span>
    </div>
  );
}

export interface SubTabOption<T extends string> {
  key: T;
  label: string;
  badgeCount?: number;
  badgeTone?: "amber" | "blue" | "emerald";
  icon?: React.ComponentType<{ className?: string }>;
}

/**
 * Smooth spring-animated tab bar using Framer Motion layoutId.
 */
export function SubTabPillBar<T extends string>({
  layoutGroupId,
  options,
  activeKey,
  onChange,
  rightSlot,
}: {
  layoutGroupId: string;
  options: SubTabOption<T>[];
  activeKey: T;
  onChange: (key: T) => void;
  rightSlot?: React.ReactNode;
}) {
  return (
    <div className="saas-card p-1.5 flex items-center justify-between gap-2">
      <LayoutGroup id={layoutGroupId}>
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar flex-nowrap w-full">
          {options.map((opt) => {
            const isActive = opt.key === activeKey;
            const Icon = opt.icon;
            return (
              <button
                key={opt.key}
                type="button"
                onClick={() => onChange(opt.key)}
                className={`relative shrink-0 px-4 py-2 text-xs font-bold rounded-2xl transition-colors flex items-center gap-2 cursor-pointer select-none ${
                  isActive ? "text-white" : "text-slate-600 hover:text-slate-900 hover:bg-slate-100/70"
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId={`${layoutGroupId}-pill`}
                    transition={{ type: "spring", stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-600 shadow-md shadow-blue-500/20"
                  />
                )}
                <span className="relative z-10 flex items-center gap-2">
                  {Icon && <Icon className={`w-3.5 h-3.5 ${isActive ? "text-white" : "text-slate-500"}`} />}
                  <span className="whitespace-nowrap">{opt.label}</span>
                  {opt.badgeCount !== undefined && opt.badgeCount > 0 && (
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[10px] font-black leading-none ${
                        isActive
                          ? "bg-white/20 text-white"
                          : opt.badgeTone === "emerald"
                          ? "bg-emerald-100 text-emerald-700"
                          : opt.badgeTone === "blue"
                          ? "bg-blue-100 text-blue-700"
                          : "bg-amber-100 text-amber-800"
                      }`}
                    >
                      {opt.badgeCount}
                    </span>
                  )}
                </span>
              </button>
            );
          })}
          {rightSlot && <div className="ml-auto shrink-0 flex items-center gap-1.5">{rightSlot}</div>}
        </div>
      </LayoutGroup>
    </div>
  );
}

export function AdminSkeletonGrid({ cards = 5 }: { cards?: number }) {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5 sm:gap-4">
        {Array.from({ length: cards }).map((_, i) => (
          <div key={i} className="saas-card p-5 space-y-3">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl shimmer-block shrink-0" />
              <div className="flex-1 space-y-2">
                <div className="h-2.5 w-16 rounded shimmer-block" />
                <div className="h-5 w-12 rounded shimmer-block" />
              </div>
            </div>
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 saas-card p-6 h-80 shimmer-block opacity-75" />
        <div className="lg:col-span-4 saas-card p-6 h-80 shimmer-block opacity-75" />
      </div>
    </div>
  );
}
