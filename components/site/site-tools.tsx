"use client";

import { useRouter } from "next/navigation";
import { createContext, use, useEffect, useMemo, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { NAV_DESTINATIONS, type SiteNavigation } from "@/shared/site-chrome";
import { isInteractionSoundEnabled, triggerMaterialSound } from "./interaction-sound";

export type CommandPostItem = {
  slug: string;
  title: string;
  tags: string[];
  date: string;
  readingTime: number;
  no: string;
};

type ToolsContextValue = {
  commandOpen: boolean;
  openCommand: () => void;
  closeCommand: () => void;
  rulerActive: boolean;
  toggleRuler: () => void;
  setRulerActive: (active: boolean) => void;
};

const ToolsContext = createContext<ToolsContextValue | null>(null);

export function useSiteTools(): ToolsContextValue {
  const ctx = use(ToolsContext);
  if (!ctx) throw new Error("useSiteTools 必须在 SiteToolsProvider 内使用");
  return ctx;
}

type PaletteItem = {
  id: string;
  group: "COMMANDS" | "ROUTES" | "ENTRIES";
  label: string;
  meta: string;
  keywords: string;
  run: () => void;
};

function isEditableElement(el: Element | null): boolean {
  if (!el || !(el instanceof HTMLElement)) return false;
  if (el.isContentEditable) return true;
  const tag = el.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
}

/**
 * 全站交互工具层：
 * - ⌘K / Ctrl+K（或非输入态 `/`）打开工业风命令面板
 * - SCALE 1:1 工程图纸测距标尺（按需挂载，Esc 或按钮退出）
 */
export function SiteToolsProvider({
  posts,
  navigation,
  children,
}: {
  posts: CommandPostItem[];
  navigation: SiteNavigation;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [commandOpen, setCommandOpen] = useState(false);
  const [rulerActive, setRulerActive] = useState(false);

  const [query, setQuery] = useState("");
  const [activeIdx, setActiveIdx] = useState(0);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [soundOn, setSoundOn] = useState(false);
  const [isDark, setIsDark] = useState(false);

  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setSoundOn(isInteractionSoundEnabled());
    setIsDark(document.documentElement.classList.contains("dark"));

    const onSound = (e: Event) => {
      const detail = (e as CustomEvent<{ enabled?: boolean }>).detail;
      if (typeof detail?.enabled === "boolean") setSoundOn(detail.enabled);
    };
    const onTheme = (e: Event) => {
      const detail = (e as CustomEvent<{ mode?: string }>).detail;
      if (detail?.mode) setIsDark(detail.mode === "dark");
    };
    window.addEventListener("blog:sound-changed", onSound);
    window.addEventListener("blog:theme-changed", onTheme);
    return () => {
      window.removeEventListener("blog:sound-changed", onSound);
      window.removeEventListener("blog:theme-changed", onTheme);
    };
  }, []);

  // 全局快捷键：⌘K / Ctrl+K / `/` 打开命令面板，Esc 退出测距
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if ((e.metaKey || e.ctrlKey) && key === "k") {
        e.preventDefault();
        setCommandOpen((o) => !o);
        return;
      }
      if (!e.metaKey && !e.ctrlKey && !e.altKey && e.key === "/" && !commandOpen && !isEditableElement(document.activeElement)) {
        e.preventDefault();
        setCommandOpen(true);
        return;
      }
      if (e.key === "Escape" && !commandOpen && rulerActive) {
        setRulerActive(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [commandOpen, rulerActive]);

  // 同步原生 <dialog> 开关态
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (commandOpen && !dialog.open) {
      setQuery("");
      setActiveIdx(0);
      setCopiedUrl(false);
      dialog.showModal();
      window.requestAnimationFrame(() => inputRef.current?.focus());
    } else if (!commandOpen && dialog.open) {
      dialog.close();
    }
  }, [commandOpen]);

  const allItems = useMemo<PaletteItem[]>(() => {
    const commands: PaletteItem[] = [
      {
        id: "cmd-theme",
        group: "COMMANDS",
        label: `切换主题（当前 ${isDark ? "深色 DRK" : "浅色 LGT"}）`,
        meta: "THEME",
        keywords: "theme dark light 主题 深色 浅色 lgt drk",
        run: () => {
          window.dispatchEvent(new CustomEvent("blog:toggle-theme"));
          triggerMaterialSound("plastic");
          setCommandOpen(false);
        },
      },
      {
        id: "cmd-sound",
        group: "COMMANDS",
        label: `材质音效（当前 ${soundOn ? "开" : "关"}）`,
        meta: "AUDIO",
        keywords: "sound audio mute 音效 声音 静音",
        run: () => {
          window.dispatchEvent(new CustomEvent("blog:toggle-sound"));
          setCommandOpen(false);
        },
      },
      {
        id: "cmd-ruler",
        group: "COMMANDS",
        label: rulerActive ? "关闭工程测距标尺" : "开启工程测距标尺",
        meta: "SCALE 1:1",
        keywords: "ruler scale blueprint 标尺 测距 图纸 像素",
        run: () => {
          triggerMaterialSound("glass");
          setRulerActive((v) => !v);
          setCommandOpen(false);
        },
      },
      {
        id: "cmd-copy-url",
        group: "COMMANDS",
        label: copiedUrl ? "已复制当前页面地址" : "复制当前页面地址",
        meta: "COPY URL",
        keywords: "copy url link 复制 链接 地址",
        run: () => {
          void navigator.clipboard?.writeText(window.location.href).catch(() => {});
          setCopiedUrl(true);
          triggerMaterialSound("plastic");
          window.setTimeout(() => setCommandOpen(false), 320);
        },
      },
    ];

    const routes: PaletteItem[] = [
      ...NAV_DESTINATIONS.map((d) => ({
        id: `route-${d.key}`,
        group: "ROUTES" as const,
        label: navigation[d.key].label,
        meta: navigation[d.key].en,
        keywords: `${navigation[d.key].label} ${navigation[d.key].en} ${d.href}`,
        run: () => {
          setCommandOpen(false);
          router.push(d.href);
        },
      })),
      {
        id: "route-resources",
        group: "ROUTES",
        label: "工程与素材",
        meta: "RESOURCES",
        keywords: "resources media 3d video 素材 资源",
        run: () => {
          setCommandOpen(false);
          router.push("/resources");
        },
      },
      {
        id: "route-rss",
        group: "ROUTES",
        label: "RSS 订阅源",
        meta: "FEED.XML",
        keywords: "rss feed xml 订阅",
        run: () => {
          setCommandOpen(false);
          window.location.assign("/feed.xml");
        },
      },
      {
        id: "route-login",
        group: "ROUTES",
        label: "后台控制台",
        meta: "LOGIN",
        keywords: "admin login 后台 登录 管理",
        run: () => {
          setCommandOpen(false);
          router.push("/login");
        },
      },
    ];

    const entries: PaletteItem[] = posts.map((p) => ({
      id: `post-${p.slug}`,
      group: "ENTRIES",
      label: p.title,
      meta: `NO.${p.no} · ${p.readingTime}M`,
      keywords: `${p.title} ${p.tags.join(" ")} ${p.no} ${p.slug}`,
      run: () => {
        setCommandOpen(false);
        router.push(`/posts/${p.slug}`);
      },
    }));

    return [...commands, ...routes, ...entries];
  }, [copiedUrl, isDark, navigation, posts, router, rulerActive, soundOn]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allItems.slice(0, 14);
    const terms = q.split(/\s+/).filter(Boolean);
    return allItems
      .filter((item) => {
        const hay = `${item.label} ${item.meta} ${item.keywords}`.toLowerCase();
        return terms.every((t) => hay.includes(t));
      })
      .slice(0, 16);
  }, [allItems, query]);

  useEffect(() => {
    setActiveIdx((i) => (filtered.length === 0 ? 0 : Math.min(i, filtered.length - 1)));
  }, [filtered.length]);

  const ctxValue = useMemo<ToolsContextValue>(
    () => ({
      commandOpen,
      openCommand: () => setCommandOpen(true),
      closeCommand: () => setCommandOpen(false),
      rulerActive,
      toggleRuler: () => setRulerActive((v) => !v),
      setRulerActive,
    }),
    [commandOpen, rulerActive],
  );

  return (
    <ToolsContext value={ctxValue}>
      {children}

      {/* 控制台命令面板（⌘K） */}
      <dialog
        ref={dialogRef}
        aria-label="控制台命令面板"
        onClose={() => setCommandOpen(false)}
        onCancel={(e) => {
          e.preventDefault();
          setCommandOpen(false);
        }}
        onClick={(e) => {
          if (e.target === dialogRef.current) setCommandOpen(false);
        }}
        className="m-auto w-[min(92vw,38rem)] border border-[rgba(232,228,218,0.28)] bg-[#141416] p-0 text-[#e8e4da] shadow-[0_24px_60px_rgba(0,0,0,0.65)] backdrop:bg-black/60"
      >
        <div className="flex items-center justify-between gap-3 border-b border-[rgba(232,228,218,0.16)] bg-[#1b1b1e] px-4 py-2.5">
          <span className="silk-strip">CMD / CTL-K</span>
          <span className="mono text-[0.5625rem] tracking-[0.14em] text-[#8e8a80] uppercase">
            ↑↓ SELECT · ↵ RUN · ESC CLOSE
          </span>
        </div>

        <div className="border-b border-[rgba(232,228,218,0.14)] p-3">
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIdx(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setActiveIdx((i) => (filtered.length ? (i + 1) % filtered.length : 0));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setActiveIdx((i) => (filtered.length ? (i - 1 + filtered.length) % filtered.length : 0));
              } else if (e.key === "Enter" && filtered[activeIdx]) {
                e.preventDefault();
                filtered[activeIdx].run();
              }
            }}
            placeholder="输入命令、路由或文章关键词…"
            aria-label="搜索命令、页面或文章"
            className="groove w-full !border-[#3a3a3e] !bg-[#1a1a1d] !text-[#e8e4da] placeholder:!text-[#6b6862]"
          />
        </div>

        <div className="max-h-[55vh] overflow-y-auto p-2">
          {filtered.length === 0 ? (
            <p className="mono px-3 py-8 text-center text-[0.6875rem] tracking-[0.12em] text-[#8e8a80] uppercase">
              NO COMMANDS OR ENTRIES MATCH
            </p>
          ) : (
            <ul role="listbox" aria-label="匹配指令">
              {filtered.map((item, idx) => {
                const selected = idx === activeIdx;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={selected}
                      onMouseEnter={() => setActiveIdx(idx)}
                      onClick={() => item.run()}
                      className={cn(
                        "flex w-full cursor-pointer items-center justify-between gap-4 border-l-2 px-3 py-2.5 text-left transition-colors",
                        selected
                          ? "border-accent bg-[rgba(255,106,53,0.12)] text-[#f5f2eb]"
                          : "border-transparent text-[#c9c4b8] hover:bg-white/5",
                      )}
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <span className="mono shrink-0 text-[0.5625rem] tracking-[0.14em] text-[#6b6862] uppercase">
                          {item.group}
                        </span>
                        <span className="truncate text-[0.875rem]">{item.label}</span>
                      </span>
                      <span className="mono shrink-0 text-[0.625rem] tracking-[0.1em] text-[#ffa94d] tabular-nums uppercase">
                        {item.meta}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </dialog>

      {/* 工程图纸测距标尺（SCALE 1:1） */}
      {rulerActive && <BlueprintRuler onExit={() => setRulerActive(false)} />}
    </ToolsContext>
  );
}

function BlueprintRuler({ onExit }: { onExit: () => void }) {
  const [cursor, setCursor] = useState({ x: 0, y: 0, active: false });
  const [viewport, setViewport] = useState({ w: 0, h: 0 });
  const [dragBox, setDragBox] = useState<{ x1: number; y1: number; x2: number; y2: number } | null>(null);
  const dragging = useRef(false);

  useEffect(() => {
    const sync = () => setViewport({ w: window.innerWidth, h: window.innerHeight });
    sync();
    window.addEventListener("resize", sync);
    return () => window.removeEventListener("resize", sync);
  }, []);

  const dx = dragBox ? Math.abs(Math.round(dragBox.x2 - dragBox.x1)) : 0;
  const dy = dragBox ? Math.abs(Math.round(dragBox.y2 - dragBox.y1)) : 0;
  const dist = dragBox ? Math.round(Math.hypot(dx, dy)) : 0;
  const left = dragBox ? Math.min(dragBox.x1, dragBox.x2) : 0;
  const top = dragBox ? Math.min(dragBox.y1, dragBox.y2) : 0;

  return (
    <div className="no-print fixed inset-0 z-50">
      {/* 透明测距捕获层：按住拖动拉出虚线工程测量框 */}
      <div
        aria-label="工程图纸测距画布：按住拖拉测量距离，按 Escape 退出"
        className="absolute inset-0 cursor-crosshair touch-none"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          dragging.current = true;
          setCursor({ x: Math.round(e.clientX), y: Math.round(e.clientY), active: true });
          setDragBox({ x1: e.clientX, y1: e.clientY, x2: e.clientX, y2: e.clientY });
        }}
        onPointerMove={(e) => {
          setCursor({ x: Math.round(e.clientX), y: Math.round(e.clientY), active: true });
          if (dragging.current) {
            setDragBox((b) => (b ? { ...b, x2: e.clientX, y2: e.clientY } : null));
          }
        }}
        onPointerUp={() => {
          dragging.current = false;
        }}
        onPointerCancel={() => {
          dragging.current = false;
        }}
      />

      {/* 十字准线 */}
      {cursor.active && (
        <>
          <span
            aria-hidden
            className="pointer-events-none fixed inset-x-0 h-px bg-accent/45"
            style={{ top: `${cursor.y}px` }}
          />
          <span
            aria-hidden
            className="pointer-events-none fixed inset-y-0 w-px bg-accent/45"
            style={{ left: `${cursor.x}px` }}
          />
        </>
      )}

      {/* 拖拉测量框 */}
      {dragBox && (dx > 2 || dy > 2) && (
        <div
          aria-hidden
          className="pointer-events-none fixed border border-dashed border-accent bg-accent/10"
          style={{ left: `${left}px`, top: `${top}px`, width: `${dx}px`, height: `${dy}px` }}
        >
          <span className="mono absolute -top-6 left-0 whitespace-nowrap border border-line-ink bg-paper px-1.5 py-0.5 text-[0.625rem] tracking-[0.08em] text-ink tabular-nums dark:bg-[#141416]">
            {dx}×{dy}PX · L={dist}PX · {(dx / 8).toFixed(1)}×8PT
          </span>
        </div>
      )}

      {/* 右下角实时测距铭牌 HUD */}
      <div className="fixed right-4 bottom-4 z-10 flex flex-wrap items-center gap-3 border border-line-ink bg-paper/95 px-3 py-2 shadow-[0_6px_20px_rgba(0,0,0,0.28)] dark:bg-[#141416]/95">
        <span className="led led-signal led-live shrink-0" aria-hidden />
        <div className="mono flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.625rem] tracking-[0.1em] uppercase tabular-nums">
          <span className="text-accent-ink">SCALE 1:1</span>
          <span className="text-ink">
            X {cursor.x} · Y {cursor.y}
          </span>
          <span className="hidden text-muted sm:inline">
            VP {viewport.w}×{viewport.h}
          </span>
          {dragBox && (dx > 2 || dy > 2) ? (
            <span className="text-ink">
              Δ {dx}×{dy}
            </span>
          ) : (
            <span className="text-faint">按住拖拉测距</span>
          )}
        </div>
        <button
          type="button"
          onClick={onExit}
          className="keybtn min-h-7 px-2.5 text-[0.5625rem]"
        >
          退出 ESC
        </button>
      </div>
    </div>
  );
}

/** 站头命令面板触发键（CMD ⌘K） */
export function CommandTrigger({ className }: { className?: string }) {
  const { openCommand } = useSiteTools();
  return (
    <button
      type="button"
      data-material-sound="plastic"
      aria-label="打开命令面板（快捷键 Command+K 或 /）"
      title="命令面板 (⌘K / /)"
      onClick={openCommand}
      className={cn(
        "mono inline-flex shrink-0 cursor-pointer items-center gap-1.5 border border-line-strong px-2 py-1.5 text-[0.625rem] tracking-[0.06em] text-muted uppercase transition-colors hover:border-line-ink hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
        className,
      )}
    >
      <span>CMD</span>
      <span aria-hidden className="hidden text-faint sm:inline">
        ⌘K
      </span>
    </button>
  );
}

/** 首页状态面板 SCALE 1:1 测距模式开关 */
export function ScaleTrigger({ label, className }: { label: string; className?: string }) {
  const { rulerActive, toggleRuler } = useSiteTools();
  return (
    <button
      type="button"
      data-material-sound="glass"
      aria-pressed={rulerActive}
      title={rulerActive ? "关闭工程测距标尺" : "开启工程图纸测距模式"}
      onClick={toggleRuler}
      className={cn(
        "mono inline-flex cursor-pointer items-center justify-end gap-1.5 text-[0.625rem] tracking-[0.16em] uppercase transition-opacity hover:opacity-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
        rulerActive ? "text-accent-ink opacity-100" : "opacity-55",
        className,
      )}
    >
      {rulerActive && <span aria-hidden className="size-1.5 rounded-full bg-accent" />}
      <span>{label}</span>
    </button>
  );
}
