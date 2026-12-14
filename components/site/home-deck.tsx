"use client";

import { createContext, use, useEffect, useMemo, useRef, useState } from "react";
import type { PostMeta } from "@/lib/types";
import { GlowScreen } from "@/components/ui/hardware";
import { dateParts } from "./num-text";
import { entryNo, PostIndex } from "./post-index";
import { useActiveInView } from "./use-active-in-view";

/** 旋钮每档 30°，-135°～135° 共 10 档：第 0 档为全部，其余按篇数取前 9 个分类 */
const STEP = 30;
const MAX_CATS = 9;
const CHANNEL_COUNT = 4;

type Deck = {
  posts: PostMeta[];
  visible: PostMeta[];
  stops: string[];
  stop: number;
  setStop: (stop: number) => void;
  hover: string | null;
  setHover: (slug: string | null) => void;
};

const DeckContext = createContext<Deck | null>(null);

export function useDeck(): Deck {
  const deck = use(DeckContext);
  if (!deck) throw new Error("首页面板组件必须放在 HomeDeckProvider 内");
  return deck;
}

/** 首页面板与目录的共享状态：旋钮档位（分类筛选）与当前指向的文章 */
export function HomeDeckProvider({ posts, children }: { posts: PostMeta[]; children: React.ReactNode }) {
  const [stop, setStop] = useState(0);
  const [hover, setHover] = useState<string | null>(null);

  const stops = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of posts) {
      const cat = p.tags[0];
      if (cat) counts.set(cat, (counts.get(cat) ?? 0) + 1);
    }
    const cats = [...counts].sort((a, b) => b[1] - a[1]).slice(0, MAX_CATS);
    return ["", ...cats.map(([cat]) => cat)];
  }, [posts]);

  const cat = stops[stop] ?? "";
  const visible = useMemo(() => (cat ? posts.filter((p) => p.tags[0] === cat) : posts), [posts, cat]);

  const deck = useMemo(
    () => ({ posts, visible, stops, stop: cat ? stop : 0, setStop, hover, setHover }),
    [posts, visible, stops, stop, cat, hover],
  );

  return <DeckContext value={deck}>{children}</DeckContext>;
}

/**
 * 荧光屏（P1 待机轮播）：
 * - 悬停/聚焦目录行时锁定读那一篇的编号与阅读时长；
 * - 未悬停时每 4.5s 在 4 组真实统计频道间轮播（离屏或切后台暂停），点击可手动切换。
 */
export function DeckScreen({ online, entries }: { online: string; entries: string }) {
  const { posts, visible, stops, stop, hover } = useDeck();
  const [channel, setChannel] = useState(0);
  const screenRef = useRef<HTMLButtonElement>(null);
  const active = useActiveInView(screenRef);

  const index = hover ? posts.findIndex((p) => p.slug === hover) : -1;
  const post = index >= 0 ? posts[index] : undefined;
  const cat = stops[stop];

  useEffect(() => {
    if (!active || post) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setInterval(() => {
      setChannel((c) => (c + 1) % CHANNEL_COUNT);
    }, 4500);
    return () => window.clearInterval(timer);
  }, [active, post]);

  const stats = useMemo(() => {
    const totalWords = visible.reduce((n, p) => n + p.wordCount, 0);
    const totalRead = visible.reduce((n, p) => n + p.readingTime, 0);
    const latest = visible[0] ?? posts[0];
    const latestIdx = latest ? posts.indexOf(latest) : -1;
    const latestDate = latest ? dateParts(latest.date) : null;
    return { totalWords, totalRead, latest, latestIdx, latestDate };
  }, [visible, posts]);

  let label = cat ? `CAT / ${cat}` : online;
  let displayValue = String(visible.length).padStart(2, "0");
  let unit = entries;

  if (post) {
    label = `NO.${entryNo(index, posts.length)}`;
    displayValue = String(post.readingTime).padStart(2, "0");
    unit = "MIN READ";
  } else if (channel === 1) {
    label = cat ? `${cat} / WORDS` : "TOTAL WORDS";
    displayValue = stats.totalWords.toLocaleString("en-US");
    unit = "WORDS";
  } else if (channel === 2) {
    label = cat ? `${cat} / TIME` : "READ TIME";
    displayValue = String(stats.totalRead).padStart(2, "0");
    unit = "MIN TOTAL";
  } else if (channel === 3 && stats.latest && stats.latestDate) {
    label = `LATEST / NO.${entryNo(Math.max(0, stats.latestIdx), posts.length)}`;
    displayValue = `${stats.latestDate.month}.${stats.latestDate.day}`;
    unit = stats.latestDate.year;
  }

  return (
    <button
      ref={screenRef}
      type="button"
      data-material-sound="glass"
      aria-label={`状态屏：${label} ${displayValue} ${unit}，点击切换显示频道`}
      onClick={() => setChannel((c) => (c + 1) % CHANNEL_COUNT)}
      className="block w-full cursor-pointer text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
    >
      <GlowScreen className="px-3 py-2.5">
        <div className="relative z-[1] flex items-baseline justify-between gap-3">
          <span className="min-w-0 truncate text-[0.625rem] tracking-[0.18em]">{label}</span>
          <span aria-hidden className="led led-green led-live shrink-0 scale-[0.85]" />
        </div>
        {/* key 随读数变化：重挂载以重播 lcd-refresh */}
        <p
          key={`${label}|${displayValue}|${unit}`}
          className="lcd-refresh relative z-[1] mt-1 truncate text-[1.375rem] leading-none tracking-[0.08em] tabular-nums"
        >
          {displayValue}
          <span className="ml-1.5 text-[0.5625rem] tracking-[0.18em]">{unit}</span>
        </p>
        <div aria-hidden className="relative z-[1] mt-2 flex items-center gap-1">
          {Array.from({ length: CHANNEL_COUNT }, (_, i) => (
            <span
              key={i}
              className={
                !post && channel === i
                  ? "h-[2px] flex-1 bg-[#ffa94d] shadow-[0_0_6px_rgba(255,169,77,0.7)]"
                  : "h-[2px] flex-1 bg-[#ffa94d]/20"
              }
            />
          ))}
        </div>
      </GlowScreen>
    </button>
  );
}

/** 旋钮（P3 惯性与 LED 环）：拖动实时跟手并在档位间吸合，松开带机械阻尼 */
export function DeckKnob({ size = 44 }: { size?: number }) {
  const { stops, stop, setStop } = useDeck();
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const [dragAngle, setDragAngle] = useState<number | null>(null);
  const last = stops.length - 1;

  const angleFromPointer = (e: React.PointerEvent<HTMLSpanElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const raw = (Math.atan2(e.clientX - (r.left + r.width / 2), r.top + r.height / 2 - e.clientY) * 180) / Math.PI;
    const minDeg = -135;
    const maxDeg = last * STEP - 135;
    return Math.min(maxDeg, Math.max(minDeg, raw));
  };

  const stopFromDeg = (deg: number) => Math.min(last, Math.max(0, Math.round((deg + 135) / STEP)));

  const displayAngle = dragAngle ?? stop * STEP - 135;
  const ringSize = size + 24;
  const center = ringSize / 2;
  const ledRadius = size / 2 + 7;

  return (
    <div className="flex items-center gap-3">
      <span
        role="slider"
        tabIndex={0}
        aria-label="按分类筛选目录"
        aria-valuemin={0}
        aria-valuemax={last}
        aria-valuenow={stop}
        aria-valuetext={stops[stop] || "全部"}
        data-material-sound="plastic"
        data-dragging={dragAngle !== null ? "true" : undefined}
        className="knob-ring knob-ring--leds knob-dial relative"
        style={{ ["--angle" as string]: `${displayAngle}deg`, padding: "12px" }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { x: e.clientX, y: e.clientY, moved: false };
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d) return;
          if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 4) return;
          d.moved = true;
          const deg = angleFromPointer(e);
          setDragAngle(deg);
          const nextStop = stopFromDeg(deg);
          if (nextStop !== stop) setStop(nextStop);
        }}
        onPointerUp={() => {
          if (drag.current && !drag.current.moved) setStop(stop >= last ? 0 : stop + 1);
          drag.current = null;
          setDragAngle(null);
        }}
        onPointerCancel={() => {
          drag.current = null;
          setDragAngle(null);
        }}
        onKeyDown={(e) => {
          const next =
            e.key === "ArrowRight" || e.key === "ArrowUp"
              ? Math.min(last, stop + 1)
              : e.key === "ArrowLeft" || e.key === "ArrowDown"
                ? Math.max(0, stop - 1)
                : e.key === "Home"
                  ? 0
                  : e.key === "End"
                    ? last
                    : null;
          if (next === null) return;
          e.preventDefault();
          setStop(next);
        }}
      >
        <svg
          aria-hidden
          viewBox={`0 0 ${ringSize} ${ringSize}`}
          className="pointer-events-none absolute inset-0 size-full"
        >
          {stops.map((label, idx) => {
            const rad = ((idx * STEP - 135 - 90) * Math.PI) / 180;
            const cx = center + Math.cos(rad) * ledRadius;
            const cy = center + Math.sin(rad) * ledRadius;
            const ledClass =
              idx === stop ? "knob-led-active" : idx < stop ? "knob-led-trail" : "knob-led-idle";
            return <circle key={label || "all"} cx={cx} cy={cy} r={idx === stop ? 2.1 : 1.5} className={ledClass} />;
          })}
        </svg>
        <span aria-hidden className="knob" style={{ ["--knob" as string]: `${size}px` }} />
      </span>

      <div className="min-w-0">
        <span className="mono block truncate text-[0.625rem] tracking-[0.12em] uppercase">
          {stops[stop] || "ALL"}
        </span>
        <span className="mono block text-[0.5625rem] tracking-[0.14em] tabular-nums opacity-60">
          {String(stop).padStart(2, "0")}/{String(last).padStart(2, "0")}
        </span>
      </div>
    </div>
  );
}

/** 首页目录：按旋钮档位筛选，并把指向的行报给荧光屏 */
export function HomePostIndex() {
  const { posts, visible, stops, stop, setStop, setHover } = useDeck();
  const cat = stops[stop];
  const point = (e: React.SyntheticEvent) =>
    setHover((e.target as Element).closest<HTMLElement>("[data-slug]")?.dataset.slug ?? null);
  // key 随档位变化：筛选后整组行重挂载，重播入场；悬停不会触发
  const list = useMemo(() => <PostIndex key={cat || "all"} posts={visible} all={posts} />, [visible, posts, cat]);

  return (
    <div
      onPointerOver={point}
      onPointerLeave={() => setHover(null)}
      onFocus={point}
      onBlur={() => setHover(null)}
    >
      {cat && (
        <p className="mono mb-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.6875rem] tracking-[0.08em] text-muted uppercase">
          <span aria-hidden className="led led-signal shrink-0" />
          <span className="min-w-0 [overflow-wrap:anywhere]">
            CAT / <span className="text-ink">{cat}</span> · {String(visible.length).padStart(2, "0")} / {String(posts.length).padStart(2, "0")}
          </span>
          <button
            type="button"
            onClick={() => setStop(0)}
            className="mono cursor-pointer tracking-[0.08em] uppercase underline decoration-line-strong underline-offset-4 transition-colors hover:text-accent-ink hover:decoration-accent"
          >
            显示全部
          </button>
        </p>
      )}
      {list}
    </div>
  );
}
