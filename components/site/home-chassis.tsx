"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { useDeck } from "./home-deck";
import { triggerMaterialSound } from "./interaction-sound";
import { useActiveInView } from "./use-active-in-view";

const SCREW_POSITIONS = [
  { id: "tl", label: "左上角面板螺丝", pos: "top-[7px] left-[7px]", baseRot: -38 },
  { id: "tr", label: "右上角面板螺丝", pos: "top-[7px] right-[7px]", baseRot: -12 },
  { id: "bl", label: "左下角面板螺丝", pos: "bottom-[7px] left-[7px]", baseRot: 24 },
  { id: "br", label: "右下角面板螺丝", pos: "bottom-[7px] right-[7px]", baseRot: -62 },
] as const;

const pad2 = (n: number) => String(n).padStart(2, "0");

function formatUptime(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return `${pad2(h)}:${pad2(m)}:${pad2(s)}`;
}

/**
 * 首页状态机柜外壳：4 颗真实可拧动的螺丝。
 * 全部拧动一次（4/4）后掀开隐藏「内部自检 / CHASSIS DIAGNOSTICS」电路面板，
 * 展示真实视口、设备指针、在线时长与内容库参数；支持一键「拧紧归位 / SEAL」。
 */
export function HomeChassis({
  postCount,
  totalWords,
  children,
}: {
  postCount: number;
  totalWords: number;
  children: React.ReactNode;
}) {
  const { stops, stop } = useDeck();
  const [turns, setTurns] = useState<[number, number, number, number]>([0, 0, 0, 0]);
  const [diag, setDiag] = useState({ vw: 0, vh: 0, dpr: 1, dark: false, pointer: "FINE" });
  const [uptime, setUptime] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const active = useActiveInView(rootRef);

  const turnedCount = turns.filter((t) => t > 0).length;
  const unlocked = turnedCount === 4;

  // 采样真实设备环境信息
  useEffect(() => {
    const sample = () => {
      setDiag({
        vw: window.innerWidth,
        vh: window.innerHeight,
        dpr: Math.min(window.devicePixelRatio || 1, 4),
        dark: document.documentElement.classList.contains("dark"),
        pointer: window.matchMedia("(pointer: fine)").matches ? "FINE" : "COARSE",
      });
    };
    sample();
    window.addEventListener("resize", sample);
    window.addEventListener("blog:theme-changed", sample);
    return () => {
      window.removeEventListener("resize", sample);
      window.removeEventListener("blog:theme-changed", sample);
    };
  }, []);

  // 打开自检面板后统计通电时长，离屏暂停
  useEffect(() => {
    if (!unlocked || !active) return;
    const timer = window.setInterval(() => setUptime((u) => u + 1), 1000);
    return () => window.clearInterval(timer);
  }, [unlocked, active]);

  const turnScrew = (index: number) => {
    setTurns((prev) => {
      const next: [number, number, number, number] = [...prev] as [number, number, number, number];
      next[index] = next[index] + 1;
      return next;
    });
  };

  const sealChassis = () => {
    triggerMaterialSound("metal");
    setTurns([0, 0, 0, 0]);
  };

  return (
    <div
      ref={rootRef}
      className={cn(
        "metal relative p-4 pt-6 pb-5 transition-shadow duration-200",
        unlocked && "metal-dark",
      )}
    >
      {SCREW_POSITIONS.map((s, idx) => (
        <button
          key={s.id}
          type="button"
          aria-label={`${s.label}（已拧动 ${turns[idx]} 次）`}
          aria-pressed={turns[idx] > 0}
          title={unlocked ? "机柜已开启" : `点击拧动螺丝 (${turnedCount}/4)`}
          data-material-sound="metal"
          onClick={() => turnScrew(idx)}
          className={cn(
            "screw absolute z-20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
            s.pos,
            turns[idx] > 0 && "ring-1 ring-accent/45",
          )}
          style={{ ["--screw-rot" as string]: `${s.baseRot + turns[idx] * 45}deg` }}
        />
      ))}

      {!unlocked ? (
        <>
          {children}
          {turnedCount > 0 && (
            <span
              aria-live="polite"
              className="mono pointer-events-none absolute right-5 bottom-1.5 text-[0.5rem] tracking-[0.16em] text-accent-ink uppercase"
            >
              LOOSE {turnedCount}/4
            </span>
          )}
        </>
      ) : (
        <div
          aria-label="机柜内部自检面板"
          className="relative z-10 min-h-[16.5rem] rounded-[2px] border border-[rgba(232,228,218,0.16)] bg-[#111312] p-3 text-[#e8e4da]"
          style={{
            backgroundImage:
              "linear-gradient(rgba(200,232,90,0.045) 1px, transparent 1px), linear-gradient(90deg, rgba(200,232,90,0.045) 1px, transparent 1px)",
            backgroundSize: "14px 14px",
          }}
        >
          <div className="flex items-center justify-between gap-2 border-b border-[rgba(232,228,218,0.16)] pb-2">
            <span className="mono flex items-center gap-2 text-[0.5625rem] tracking-[0.16em] text-[#c8e85a] uppercase">
              <span aria-hidden className="led led-green led-live scale-75" />
              CHASSIS / DIAG-01
            </span>
            <span className="mono text-[0.5625rem] tracking-[0.12em] text-[#ffa94d] tabular-nums">
              OPEN 4/4
            </span>
          </div>

          <dl className="mt-3 space-y-2">
            {[
              { k: "VIEWPORT", v: `${diag.vw}×${diag.vh} · ${diag.dpr}X` },
              { k: "THEME / PTR", v: `${diag.dark ? "DARK" : "LIGHT"} · ${diag.pointer}` },
              { k: "UPTIME", v: formatUptime(uptime) },
              { k: "ARCHIVE", v: `${pad2(postCount)} / ${totalWords.toLocaleString("en-US")}W` },
              { k: "KNOB CH", v: `${pad2(stop)} · ${stops[stop] || "ALL"}` },
            ].map((row) => (
              <div
                key={row.k}
                className="flex items-baseline justify-between gap-2 border-b border-[rgba(232,228,218,0.08)] pb-1"
              >
                <dt className="mono text-[0.5625rem] tracking-[0.14em] text-[#8e8a80] uppercase">{row.k}</dt>
                <dd className="mono truncate text-[0.625rem] tracking-[0.06em] text-[#e8e4da] tabular-nums">
                  {row.v}
                </dd>
              </div>
            ))}
          </dl>

          <div className="mt-4 flex items-center justify-between gap-3">
            <span className="mono text-[0.5rem] tracking-[0.16em] text-[#8e8a80] uppercase">
              PCB REV.03
            </span>
            <button
              type="button"
              onClick={sealChassis}
              className="keybtn keybtn-safety min-h-8 px-3 text-[0.5625rem]"
            >
              拧紧归位 / SEAL
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
