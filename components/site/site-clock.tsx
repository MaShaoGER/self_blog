"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { useActiveInView } from "./use-active-in-view";

const pad2 = (n: number) => String(n).padStart(2, "0");

/**
 * 站头实时时钟（P1）：SSR 先渲染传入日期避免水合错配，客户端挂载后按秒同步本地时间；
 * 离屏或标签页隐藏时通过 useActiveInView 暂停定时器。
 */
export function SiteClock({ initialDate, className }: { initialDate: string; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const active = useActiveInView(ref);
  const [clock, setClock] = useState<{ date: string; hh: string; mm: string; ss: string; even: boolean } | null>(null);

  useEffect(() => {
    if (!active) return;

    const sync = () => {
      const now = new Date();
      setClock({
        date: `${now.getFullYear()}.${pad2(now.getMonth() + 1)}.${pad2(now.getDate())}`,
        hh: pad2(now.getHours()),
        mm: pad2(now.getMinutes()),
        ss: pad2(now.getSeconds()),
        even: now.getSeconds() % 2 === 0,
      });
    };

    sync();
    const timer = window.setInterval(sync, 1000);
    return () => window.clearInterval(timer);
  }, [active]);

  const dateText = clock?.date ?? initialDate;

  return (
    <span
      ref={ref}
      className={cn(
        "mono hidden shrink-0 items-center gap-2 text-[0.6875rem] tracking-[0.08em] text-muted tabular-nums lg:inline-flex",
        className,
      )}
    >
      <span
        aria-hidden
        className={cn(
          "size-1.5 rounded-full bg-green transition-opacity duration-300",
          clock?.even ? "opacity-100 dark:shadow-[0_0_8px_var(--green)]" : "opacity-55",
        )}
      />
      <time dateTime={dateText.replaceAll(".", "-")}>{dateText}</time>
      {clock && (
        <span aria-hidden className="inline-flex items-baseline text-ink-soft dark:text-ink">
          <span>{clock.hh}</span>
          <span className={cn("mx-px transition-opacity duration-200", clock.even ? "opacity-100" : "opacity-40")}>
            :
          </span>
          <span>{clock.mm}</span>
          <span className={cn("mx-px transition-opacity duration-200", clock.even ? "opacity-100" : "opacity-40")}>
            :
          </span>
          <span className="text-accent-ink dark:drop-shadow-[0_0_6px_color-mix(in_oklab,var(--accent)_55%,transparent)]">
            {clock.ss}
          </span>
        </span>
      )}
    </span>
  );
}
