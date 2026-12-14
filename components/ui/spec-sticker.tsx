"use client";

import { useRef, useState } from "react";
import { cn } from "@/lib/cn";

const MAX_X = 80;
const MAX_Y = 36;
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

/**
 * 可拖拽质检贴纸（P3）：承载真实版本与统计标记。
 * 桌面支持拖移（限幅防丢）、双击或 Backspace/Escape 复位、方向键微调；移动端保持静态内联。
 */
export function SpecSticker({
  code,
  label,
  className,
}: {
  code: string;
  label: string;
  className?: string;
}) {
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const drag = useRef<{ startX: number; startY: number; baseX: number; baseY: number } | null>(null);

  return (
    <button
      type="button"
      data-material-sound="plastic"
      aria-label={`${code} ${label}，可拖拽或用方向键移动，按 Escape 复位`}
      title="拖拽贴纸位置，双击或按 Esc 复位"
      onPointerDown={(e) => {
        if (e.pointerType !== "mouse" && e.pointerType !== "pen") return;
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = { startX: e.clientX, startY: e.clientY, baseX: pos.x, baseY: pos.y };
        setDragging(true);
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d) return;
        setPos({
          x: clamp(d.baseX + (e.clientX - d.startX), -MAX_X, MAX_X),
          y: clamp(d.baseY + (e.clientY - d.startY), -MAX_Y, MAX_Y),
        });
      }}
      onPointerUp={() => {
        drag.current = null;
        setDragging(false);
      }}
      onPointerCancel={() => {
        drag.current = null;
        setDragging(false);
      }}
      onDoubleClick={() => setPos({ x: 0, y: 0 })}
      onKeyDown={(e) => {
        if (e.key === "Escape" || e.key === "Backspace") {
          setPos({ x: 0, y: 0 });
          return;
        }
        const step = 8;
        if (e.key === "ArrowLeft") {
          e.preventDefault();
          setPos((p) => ({ ...p, x: clamp(p.x - step, -MAX_X, MAX_X) }));
        } else if (e.key === "ArrowRight") {
          e.preventDefault();
          setPos((p) => ({ ...p, x: clamp(p.x + step, -MAX_X, MAX_X) }));
        } else if (e.key === "ArrowUp") {
          e.preventDefault();
          setPos((p) => ({ ...p, y: clamp(p.y - step, -MAX_Y, MAX_Y) }));
        } else if (e.key === "ArrowDown") {
          e.preventDefault();
          setPos((p) => ({ ...p, y: clamp(p.y + step, -MAX_Y, MAX_Y) }));
        }
      }}
      style={{
        transform: `translate3d(${pos.x}px, ${pos.y}px, 0) rotate(${dragging ? "-2.5deg" : "-1.5deg"}) scale(${dragging ? 1.03 : 1})`,
      }}
      className={cn(
        "spec-sticker mono relative inline-flex select-none items-center gap-2 border border-line-ink bg-paper px-2.5 py-1 text-[0.625rem] leading-none tracking-[0.14em] text-ink uppercase",
        "shadow-[2px_2px_0_var(--line-ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
        dragging
          ? "z-20 cursor-grabbing shadow-[5px_6px_0_var(--line-ink)]"
          : "cursor-grab transition-transform duration-150",
        "dark:bg-surface-2 dark:shadow-[2px_2px_0_rgba(0,0,0,0.65)]",
        className,
      )}
    >
      <span aria-hidden className="size-1.5 bg-signal" />
      <span className="text-accent-ink">{code}</span>
      <span aria-hidden className="text-faint">
        ·
      </span>
      <span className="tabular-nums">{label}</span>
    </button>
  );
}
