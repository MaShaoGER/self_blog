"use client";

import { useRef } from "react";
import { cn } from "@/lib/cn";
import { useActiveInView } from "./use-active-in-view";

export type TickerItem = {
  label: string;
  value: string;
};

/**
 * 真实数据滚动字条（P3）：只展示真实站点参数与最新记录，
 * 离屏、标签页隐藏、桌面悬停或键盘聚焦时暂停滚动。
 */
export function TelemetryTicker({ items, className }: { items: TickerItem[]; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const active = useActiveInView(ref);

  if (items.length === 0) return null;

  const track = (
    <div className="flex shrink-0 items-center gap-8 pr-8">
      {items.map((item, i) => (
        <span key={`${item.label}-${i}`} className="inline-flex items-baseline gap-2 whitespace-nowrap">
          <span className="text-faint">{item.label}</span>
          <span className="text-ink tabular-nums">{item.value}</span>
          <span aria-hidden className="ml-4 text-accent">
            /
          </span>
        </span>
      ))}
    </div>
  );

  return (
    <div
      ref={ref}
      aria-label="站点实时参数"
      className={cn(
        "ticker-wrap mono overflow-hidden border-b border-line bg-surface/55 py-2 text-[0.625rem] tracking-[0.14em] uppercase",
        className,
      )}
    >
      <div className="ticker-track flex w-max" data-paused={!active ? "true" : undefined}>
        {track}
        <div aria-hidden className="contents">
          {track}
        </div>
      </div>
    </div>
  );
}
