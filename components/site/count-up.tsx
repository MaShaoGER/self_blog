"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";

type NumberFormat = "comma" | "pad2" | "pad3" | "raw";

function formatNumber(n: number, format: NumberFormat): string {
  const rounded = Math.round(n);
  switch (format) {
    case "comma":
      return rounded.toLocaleString("en-US");
    case "pad2":
      return String(rounded).padStart(2, "0");
    case "pad3":
      return String(rounded).padStart(3, "0");
    default:
      return String(rounded);
  }
}

/**
 * L2 计数入场：SSR 与首帧直接输出目标值（零 CLS），进入视口时在 420ms（--dur-3）内
 * 从 0 按 ease-out 递增到位一次。
 */
export function CountUp({
  value,
  format = "raw",
  className,
}: {
  value: number;
  format?: NumberFormat;
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const [display, setDisplay] = useState(value);
  const played = useRef(false);

  useEffect(() => {
    setDisplay(value);
  }, [value]);

  useEffect(() => {
    const el = ref.current;
    if (!el || played.current || value <= 0) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (typeof IntersectionObserver === "undefined") return;

    let frame = 0;
    const duration = 420;

    const run = () => {
      if (played.current) return;
      played.current = true;
      const start = performance.now();
      const tick = (now: number) => {
        const progress = Math.min(1, (now - start) / duration);
        const eased = 1 - Math.pow(1 - progress, 3);
        setDisplay(value * eased);
        if (progress < 1) {
          frame = window.requestAnimationFrame(tick);
        } else {
          setDisplay(value);
        }
      };
      frame = window.requestAnimationFrame(tick);
    };

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          observer.disconnect();
          run();
        }
      },
      { threshold: 0.2 },
    );
    observer.observe(el);

    return () => {
      observer.disconnect();
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [value]);

  return (
    <span ref={ref} className={cn("tabular-nums", className)}>
      {formatNumber(display, format)}
    </span>
  );
}
