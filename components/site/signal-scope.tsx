"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { useDeck } from "./home-deck";
import { playScopeTone } from "./interaction-sound";
import { entryNo } from "./post-index";
import { useActiveInView } from "./use-active-in-view";

type ScopeMode = "wave" | "dots";
type Pulse = { nx: number; ny: number; birth: number };

const MATRIX_COLS = 16;
const MATRIX_ROWS = 6;
const PENTATONIC_HZ = [262, 294, 330, 392, 440, 523, 587, 659, 784];

function hashSeed(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 0xffffffff;
}

function defaultMatrix(): Uint8Array {
  const grid = new Uint8Array(MATRIX_COLS * MATRIX_ROWS);
  // 待机默认点亮一组极简工业斜波点阵，用户可直接擦除或续画
  const wave = [2, 3, 4, 3, 2, 1, 2, 3, 4, 4, 3, 2, 1, 2, 3, 2];
  for (let c = 0; c < MATRIX_COLS; c++) {
    const r = wave[c] ?? 2;
    grid[r * MATRIX_COLS + c] = 1;
  }
  return grid;
}

/**
 * 首页主装置（P2 升级）：可交互示波器探针 / 频谱检视 & 点阵画板。
 * - WAVE：光标探测实时改写频率/幅度并读数，点击注入阻尼脉冲波（音效开启时发声）。
 * - DOTS：有文章时联动目录高亮与点击跳转；无文章时切换为 16×6 可绘 LED 点阵板。
 */
export function SignalScope({ className }: { className?: string }) {
  const router = useRouter();
  const { posts, visible, stops, stop, hover, setHover } = useDeck();
  const [mode, setMode] = useState<ScopeMode>("wave");
  const [probeReadout, setProbeReadout] = useState<string | null>(null);
  const [matrixLitCount, setMatrixLitCount] = useState<number>(MATRIX_COLS);

  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const active = useActiveInView(containerRef);

  const probeRef = useRef<{ nx: number; ny: number; active: boolean }>({ nx: 0.5, ny: 0.5, active: false });
  const pulsesRef = useRef<Pulse[]>([]);
  const matrixRef = useRef<Uint8Array>(defaultMatrix());
  const paintStateRef = useRef<{ drawing: boolean; value: 0 | 1; lastCell: number }>({
    drawing: false,
    value: 1,
    lastCell: -1,
  });

  const hoverIdx = hover ? posts.findIndex((p) => p.slug === hover) : -1;
  const focused = hoverIdx >= 0 ? posts[hoverIdx] : undefined;
  const visibleSlice = useMemo(() => visible.slice(0, 16), [visible]);
  const isDrawMode = mode === "dots" && visibleSlice.length === 0;
  const maxWords = useMemo(
    () => Math.max(400, ...visibleSlice.map((p) => p.wordCount)),
    [visibleSlice],
  );

  const waveParams = useMemo(() => {
    const source = focused ? [focused] : visible.slice(0, 8);
    if (source.length === 0) {
      return { baseFreq: 1.5, harmonic: 2.3, amp: 0.28, mod: 0.16, seed: 0.3 };
    }
    const avgWords = source.reduce((s, p) => s + p.wordCount, 0) / source.length;
    const avgRead = source.reduce((s, p) => s + p.readingTime, 0) / source.length;
    const seed = hashSeed(source.map((p) => p.slug).join("|"));
    return {
      baseFreq: 1.6 + Math.min(3.2, avgRead / 4),
      harmonic: 2.4 + (source.length % 4) * 0.65,
      amp: focused ? 0.68 : Math.min(0.62, 0.28 + avgWords / 6000),
      mod: 0.22 + seed * 0.24,
      seed,
    };
  }, [focused, visible]);

  const countMatrix = useCallback(() => {
    let total = 0;
    const g = matrixRef.current;
    for (let i = 0; i < g.length; i++) if (g[i]) total++;
    setMatrixLitCount(total);
  }, []);

  const injectPulse = useCallback((nx: number, ny: number) => {
    const now = performance.now();
    pulsesRef.current = [...pulsesRef.current.filter((p) => now - p.birth < 1400).slice(-3), { nx, ny, birth: now }];
    playScopeTone(nx, ny);
  }, []);

  const normCoords = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return { nx: 0.5, ny: 0.5 };
    const r = canvas.getBoundingClientRect();
    const nx = r.width > 0 ? Math.min(1, Math.max(0, (clientX - r.left) / r.width)) : 0.5;
    const ny = r.height > 0 ? Math.min(1, Math.max(0, (clientY - r.top) / r.height)) : 0.5;
    return { nx, ny };
  };

  const updateWaveProbe = (nx: number, ny: number) => {
    probeRef.current = { nx, ny, active: true };
    const hz = PENTATONIC_HZ[Math.min(PENTATONIC_HZ.length - 1, Math.floor(nx * PENTATONIC_HZ.length))] ?? 440;
    const gain = (1 - ny * 2).toFixed(1);
    const signed = Number(gain) >= 0 ? `+${gain}` : gain;
    setProbeReadout(`${hz}HZ · ${signed}`);
  };

  const toggleMatrixCell = (nx: number, ny: number, forceVal?: 0 | 1) => {
    const col = Math.min(MATRIX_COLS - 1, Math.max(0, Math.floor(nx * MATRIX_COLS)));
    const row = Math.min(MATRIX_ROWS - 1, Math.max(0, Math.floor((1 - ny) * MATRIX_ROWS)));
    const idx = row * MATRIX_COLS + col;
    if (paintStateRef.current.lastCell === idx) return;
    paintStateRef.current.lastCell = idx;
    const nextVal: 0 | 1 = forceVal ?? (matrixRef.current[idx] ? 0 : 1);
    matrixRef.current[idx] = nextVal;
    countMatrix();
    if (nextVal === 1) playScopeTone(nx, ny);
    return nextVal;
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const coarse = window.matchMedia("(pointer: coarse)").matches;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const minInterval = coarse ? 83 : 33;

    let raf = 0;
    let lastDraw = 0;
    let phase = waveParams.seed * Math.PI * 2;
    let width = 0;
    let height = 0;
    let dpr = 1;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width < 1 || rect.height < 1) return;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = rect.width;
      height = rect.height;
      const targetW = Math.round(width * dpr);
      const targetH = Math.round(height * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
    };

    const drawFrame = (t: number) => {
      if (width < 1 || height < 1) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      // 示波器刻度网格（graticule）
      ctx.strokeStyle = "rgba(255, 169, 77, 0.1)";
      ctx.lineWidth = 1;
      for (let c = 1; c < 8; c++) {
        const x = Math.round((width / 8) * c) + 0.5;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
        ctx.stroke();
      }
      for (let r = 1; r < 4; r++) {
        const y = Math.round((height / 4) * r) + 0.5;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
      }

      ctx.strokeStyle = "rgba(200, 232, 90, 0.18)";
      ctx.beginPath();
      ctx.moveTo(0, Math.round(height / 2) + 0.5);
      ctx.lineTo(width, Math.round(height / 2) + 0.5);
      ctx.stroke();

      if (mode === "wave") {
        const midY = height / 2;
        const maxAmp = height * 0.38;
        const steps = Math.max(56, Math.floor(width / 2.2));
        const probe = probeRef.current;
        const pulses = pulsesRef.current.filter((p) => t - p.birth < 1400);
        pulsesRef.current = pulses;

        const freqBoost = probe.active ? 1 + (probe.nx - 0.5) * 1.4 : 1;
        const ampScale = probe.active ? Math.max(0.32, 1.12 - probe.ny * 0.72) : 1;

        const buildPath = () => {
          ctx.beginPath();
          for (let i = 0; i <= steps; i++) {
            const u = i / steps;
            const env = Math.sin(u * Math.PI);
            const y1 = Math.sin(u * Math.PI * 2 * waveParams.baseFreq * freqBoost + phase);
            const y2 = Math.sin(u * Math.PI * 2 * waveParams.harmonic - phase * 0.7) * waveParams.mod;
            const noise = Math.sin(u * 43 + t * 0.004) * 0.035;

            let pulseDelta = 0;
            for (const p of pulses) {
              const age = (t - p.birth) / 1000;
              const dist = Math.abs(u - p.nx);
              const waveFront = Math.exp(-Math.pow(dist - age * 0.65, 2) * 180) * Math.exp(-age * 2.4);
              const dir = 0.5 - p.ny >= 0 ? 1 : -1;
              pulseDelta += Math.sin((dist - age * 0.65) * 38) * waveFront * 1.15 * dir;
            }

            const y = midY - ((y1 * 0.7 + y2 + noise) * env * waveParams.amp * ampScale + pulseDelta) * maxAmp;
            const x = u * width;
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
        };

        ctx.save();
        buildPath();
        ctx.strokeStyle = focused || probe.active ? "rgba(255, 130, 50, 0.45)" : "rgba(255, 156, 74, 0.28)";
        ctx.lineWidth = 4;
        ctx.lineJoin = "round";
        ctx.stroke();

        buildPath();
        ctx.strokeStyle = focused || probe.active ? "#ffd08a" : "#ffa94d";
        ctx.lineWidth = 1.5;
        ctx.stroke();

        // 探针十字线与坐标落点
        if (probe.active) {
          const px = Math.round(probe.nx * width) + 0.5;
          const py = Math.round(probe.ny * height) + 0.5;
          ctx.strokeStyle = "rgba(200, 232, 90, 0.35)";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(px, 0);
          ctx.lineTo(px, height);
          ctx.moveTo(0, py);
          ctx.lineTo(width, py);
          ctx.stroke();

          ctx.fillStyle = "#c8e85a";
          ctx.beginPath();
          ctx.arc(px, py, 2.5, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      } else if (visibleSlice.length > 0) {
        // 有文章时：频谱列对应真实文章，悬停或点击直达
        const count = visibleSlice.length;
        const padX = 6;
        const padY = 6;
        const availW = width - padX * 2;
        const availH = height - padY * 2;
        const slotW = availW / Math.max(count, 8);
        const dotSize = Math.max(2.5, Math.min(4.5, slotW * 0.45));
        const pitchY = dotSize + 2.5;
        const maxRows = Math.max(3, Math.floor(availH / pitchY));

        visibleSlice.forEach((p, idx) => {
          const isHot = hover === p.slug;
          const ratio = Math.min(1, Math.max(0.16, p.wordCount / maxWords));
          const activeDots = Math.max(1, Math.round(ratio * maxRows));
          const cx = padX + idx * slotW + slotW / 2;

          for (let r = 0; r < maxRows; r++) {
            const cy = height - padY - r * pitchY - dotSize / 2;
            const lit = r < activeDots;
            if (lit) {
              const pulse = !reduced && r === activeDots - 1 ? 0.8 + 0.2 * Math.sin(t * 0.005 + idx) : 1;
              ctx.fillStyle = isHot
                ? `rgba(200, 232, 90, ${pulse})`
                : r >= maxRows - 1
                  ? `rgba(255, 110, 40, ${0.95 * pulse})`
                  : `rgba(255, 169, 77, ${0.82 * pulse})`;
            } else {
              ctx.fillStyle = "rgba(255, 169, 77, 0.1)";
            }
            ctx.fillRect(cx - dotSize / 2, cy - dotSize / 2, dotSize, dotSize);
          }
        });
      } else {
        // 无文章时：16×6 可绘 LED 点阵板
        const padX = 6;
        const padY = 5;
        const cellW = (width - padX * 2) / MATRIX_COLS;
        const cellH = (height - padY * 2) / MATRIX_ROWS;
        const dot = Math.max(3, Math.min(cellW, cellH) * 0.56);
        const grid = matrixRef.current;

        for (let r = 0; r < MATRIX_ROWS; r++) {
          for (let c = 0; c < MATRIX_COLS; c++) {
            const lit = grid[r * MATRIX_COLS + c] === 1;
            const cx = padX + c * cellW + cellW / 2;
            const cy = height - padY - r * cellH - cellH / 2;
            if (lit) {
              const shimmer = !reduced ? 0.86 + 0.14 * Math.sin(t * 0.004 + c * 0.5 + r) : 1;
              ctx.fillStyle = `rgba(255, 169, 77, ${shimmer})`;
              ctx.fillRect(cx - dot / 2, cy - dot / 2, dot, dot);
            } else {
              ctx.fillStyle = "rgba(255, 169, 77, 0.12)";
              ctx.fillRect(cx - dot / 2, cy - dot / 2, dot, dot);
            }
          }
        }
      }
    };

    resize();
    drawFrame(performance.now());

    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => {
      resize();
      drawFrame(performance.now());
    }) : null;
    observer?.observe(canvas);

    if (!active || reduced) {
      return () => observer?.disconnect();
    }

    const loop = (now: number) => {
      if (now - lastDraw >= minInterval) {
        const dt = lastDraw ? (now - lastDraw) / 1000 : 0.033;
        lastDraw = now;
        phase += dt * (focused || probeRef.current.active ? 2.6 : 1.5);
        drawFrame(now);
      }
      raf = window.requestAnimationFrame(loop);
    };
    raf = window.requestAnimationFrame(loop);

    return () => {
      observer?.disconnect();
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, [active, focused, hover, maxWords, mode, visibleSlice, waveParams]);

  const cat = stops[stop];
  const badge =
    mode === "wave" && probeReadout
      ? probeReadout
      : focused
        ? `NO.${entryNo(hoverIdx, posts.length)}`
        : isDrawMode
          ? `DRAW ${String(matrixLitCount).padStart(2, "0")}/96`
          : cat
            ? `CH ${String(stop).padStart(2, "0")}/${String(stops.length - 1).padStart(2, "0")}`
            : `N=${String(visible.length).padStart(2, "0")}`;

  return (
    <div
      ref={containerRef}
      className={cn("lcd-glow relative mt-2.5 p-2", className)}
    >
      <div className="relative z-[1] mb-1 flex items-center justify-between gap-2 text-[0.5625rem] tracking-[0.16em] uppercase">
        <span className="min-w-0 truncate opacity-90">
          {mode === "wave" ? "OSC / WAVE" : isDrawMode ? "LED / MATRIX" : "DOT / DIST"}
        </span>
        <div className="flex shrink-0 items-center gap-2">
          <span className="tabular-nums opacity-75">{badge}</span>
          {isDrawMode && (
            <button
              type="button"
              data-material-sound="glass"
              onClick={() => {
                matrixRef.current = new Uint8Array(MATRIX_COLS * MATRIX_ROWS);
                countMatrix();
              }}
              className="cursor-pointer border border-[#ffa94d]/35 px-1 py-px text-[0.5rem] leading-none tracking-[0.12em] text-[#ffa94d] transition-colors hover:border-[#ffa94d] hover:bg-[#ffa94d]/15 focus-visible:outline-1 focus-visible:outline-[#ffa94d]"
              title="清空点阵"
            >
              CLR
            </button>
          )}
          <button
            type="button"
            data-material-sound="glass"
            aria-label={`切换监测模式，当前 ${mode === "wave" ? "示波器" : "点阵"}`}
            onClick={() => {
              setProbeReadout(null);
              probeRef.current.active = false;
              setMode((m) => (m === "wave" ? "dots" : "wave"));
            }}
            className="cursor-pointer border border-[#ffa94d]/35 px-1.5 py-px text-[0.5rem] leading-none tracking-[0.14em] text-[#ffa94d] transition-colors hover:border-[#ffa94d] hover:bg-[#ffa94d]/15 focus-visible:outline-1 focus-visible:outline-[#ffa94d]"
          >
            {mode === "wave" ? "DOTS" : "WAVE"}
          </button>
        </div>
      </div>

      <canvas
        ref={canvasRef}
        tabIndex={0}
        aria-label={
          mode === "wave"
            ? "示波器探针区：移动调节波形，点击发射脉冲"
            : isDrawMode
              ? "互动点阵板：点击或拖动点亮 LED 格点"
              : "文章篇幅频谱：划过联动目录，点击打开文章"
        }
        onPointerMove={(e) => {
          const { nx, ny } = normCoords(e.clientX, e.clientY);
          if (mode === "wave") {
            updateWaveProbe(nx, ny);
            return;
          }
          if (visibleSlice.length > 0) {
            const idx = Math.min(
              visibleSlice.length - 1,
              Math.max(0, Math.floor(nx * Math.max(visibleSlice.length, 8))),
            );
            const target = visibleSlice[idx];
            if (target && target.slug !== hover) setHover(target.slug);
          } else if (paintStateRef.current.drawing) {
            toggleMatrixCell(nx, ny, paintStateRef.current.value);
          }
        }}
        onPointerDown={(e) => {
          const { nx, ny } = normCoords(e.clientX, e.clientY);
          if (mode === "wave") {
            updateWaveProbe(nx, ny);
            injectPulse(nx, ny);
            return;
          }
          if (visibleSlice.length > 0) {
            const idx = Math.min(
              visibleSlice.length - 1,
              Math.max(0, Math.floor(nx * Math.max(visibleSlice.length, 8))),
            );
            const target = visibleSlice[idx];
            if (target) router.push(`/posts/${target.slug}`);
            return;
          }
          e.currentTarget.setPointerCapture(e.pointerId);
          paintStateRef.current.lastCell = -1;
          const nextVal = toggleMatrixCell(nx, ny) ?? 1;
          paintStateRef.current.drawing = true;
          paintStateRef.current.value = nextVal;
        }}
        onPointerUp={() => {
          paintStateRef.current.drawing = false;
          paintStateRef.current.lastCell = -1;
        }}
        onPointerCancel={() => {
          paintStateRef.current.drawing = false;
          paintStateRef.current.lastCell = -1;
        }}
        onPointerLeave={() => {
          probeRef.current.active = false;
          setProbeReadout(null);
          paintStateRef.current.drawing = false;
          if (mode === "dots" && visibleSlice.length > 0) setHover(null);
        }}
        onKeyDown={(e) => {
          if (mode === "wave") {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              injectPulse(probeRef.current.nx, probeRef.current.ny);
            } else if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
              e.preventDefault();
              const delta = e.key === "ArrowRight" ? 0.08 : -0.08;
              const nx = Math.min(1, Math.max(0, probeRef.current.nx + delta));
              updateWaveProbe(nx, probeRef.current.ny);
            } else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
              e.preventDefault();
              const delta = e.key === "ArrowDown" ? 0.1 : -0.1;
              const ny = Math.min(1, Math.max(0, probeRef.current.ny + delta));
              updateWaveProbe(probeRef.current.nx, ny);
            }
          } else if (visibleSlice.length > 0) {
            const cur = visibleSlice.findIndex((p) => p.slug === hover);
            if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
              e.preventDefault();
              const next =
                e.key === "ArrowRight"
                  ? Math.min(visibleSlice.length - 1, cur < 0 ? 0 : cur + 1)
                  : Math.max(0, cur <= 0 ? 0 : cur - 1);
              setHover(visibleSlice[next]?.slug ?? null);
            } else if (e.key === "Enter" && hover) {
              router.push(`/posts/${hover}`);
            }
          } else if (e.key === "Backspace" || e.key === "Delete") {
            e.preventDefault();
            matrixRef.current = new Uint8Array(MATRIX_COLS * MATRIX_ROWS);
            countMatrix();
          }
        }}
        className="relative z-[1] block h-[64px] w-full cursor-crosshair touch-none focus-visible:outline-1 focus-visible:outline-[#ffa94d]"
      />
    </div>
  );
}
