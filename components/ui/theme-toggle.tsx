"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";

type Mode = "light" | "dark";

let animTimer: number | undefined;

function apply(mode: Mode) {
  const root = document.documentElement;
  // 只在用户主动切换时开启颜色过渡；首屏由内联脚本上色，不经过这里，不会闪。
  root.classList.add("theme-anim");
  root.classList.toggle("dark", mode === "dark");
  root.style.colorScheme = mode;
  window.clearTimeout(animTimer);
  animTimer = window.setTimeout(() => root.classList.remove("theme-anim"), 300);
  try {
    localStorage.setItem("theme", mode);
  } catch {}
  window.dispatchEvent(new CustomEvent("blog:theme-changed", { detail: { mode } }));
}

/**
 * 主题拨杆（写实控件 1/5）：轨道凹槽 + 橡胶手柄，两态。
 * 原生 button + aria-pressed，键盘可操作；激活侧位于深色手柄上方，使用高对比浅字。
 */
export function ThemeToggle({ className }: { className?: string }) {
  const [mode, setMode] = useState<Mode | null>(null);
  const modeRef = useRef<Mode>("light");

  useEffect(() => {
    const stored = (() => {
      try {
        return localStorage.getItem("theme") as Mode | null;
      } catch {
        return null;
      }
    })();
    const initial: Mode =
      stored ?? (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
    modeRef.current = initial;
    setMode(initial);
  }, []);

  useEffect(() => {
    const onToggle = () => {
      const next: Mode = modeRef.current === "dark" ? "light" : "dark";
      modeRef.current = next;
      setMode(next);
      apply(next);
    };
    window.addEventListener("blog:toggle-theme", onToggle);
    return () => window.removeEventListener("blog:toggle-theme", onToggle);
  }, []);

  const isDark = mode === "dark";

  return (
    <button
      type="button"
      role="switch"
      aria-checked={isDark}
      aria-pressed={isDark}
      aria-label={isDark ? "切换到浅色主题" : "切换到深色主题"}
      title="LGT / DRK"
      data-material-sound="plastic"
      onClick={() => {
        const next: Mode = isDark ? "light" : "dark";
        modeRef.current = next;
        setMode(next);
        apply(next);
      }}
      className={cn("lever group shrink-0", className)}
    >
      <span className="sr-only">{isDark ? "DRK" : "LGT"}</span>
      <span
        aria-hidden
        className={cn(
          "mono relative z-[1] flex w-1/2 justify-center text-[0.625rem] tracking-[0.12em] uppercase transition-colors",
          !isDark ? "text-[#f2eee4]" : "text-[#7d7970]",
        )}
      >
        LGT
      </span>
      <span
        aria-hidden
        className={cn(
          "mono relative z-[1] flex w-1/2 justify-center text-[0.625rem] tracking-[0.12em] uppercase transition-colors",
          isDark ? "text-[#f2eee4]" : "text-[#5b564c]",
        )}
      >
        DRK
      </span>
    </button>
  );
}
