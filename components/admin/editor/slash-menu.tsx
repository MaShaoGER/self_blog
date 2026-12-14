"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Editor } from "@tiptap/react";
import {
  AlertCircle,
  AlertTriangle,
  CheckSquare,
  Code2,
  Heading1,
  Heading2,
  Heading3,
  ImagePlus,
  Info,
  Lightbulb,
  List,
  ListOrdered,
  Minus,
  Quote,
  Table2,
  Video,
} from "lucide-react";
import { cn } from "@/lib/cn";

export type SlashActionContext = {
  openMedia: () => void;
  openVideo: () => void;
};

type SlashItem = {
  id: string;
  title: string;
  desc: string;
  keywords: string[];
  tag: string;
  icon: typeof Heading2;
  run: (editor: Editor, ctx: SlashActionContext) => void;
};

const SLASH_ITEMS: SlashItem[] = [
  {
    id: "h2",
    title: "章节标题",
    desc: "带自动编号的大节标题",
    keywords: ["h2", "heading", "biaoti", "标题", "章节"],
    tag: "H2",
    icon: Heading2,
    run: (editor) => editor.chain().focus().toggleHeading({ level: 2 }).run(),
  },
  {
    id: "h3",
    title: "小节标题",
    desc: "二级子标题",
    keywords: ["h3", "heading", "xiaojie", "标题", "小节"],
    tag: "H3",
    icon: Heading3,
    run: (editor) => editor.chain().focus().toggleHeading({ level: 3 }).run(),
  },
  {
    id: "h1",
    title: "一级大标题",
    desc: "正文内主标题",
    keywords: ["h1", "heading", "标题"],
    tag: "H1",
    icon: Heading1,
    run: (editor) => editor.chain().focus().toggleHeading({ level: 1 }).run(),
  },
  {
    id: "callout-note",
    title: "提示块 · 提示",
    desc: "补充背景与一般性说明",
    keywords: ["callout", "note", "tishi", "提示", "说明"],
    tag: "NOTE",
    icon: Info,
    run: (editor) => editor.chain().focus().setCallout({ kind: "note" }).run(),
  },
  {
    id: "callout-tip",
    title: "提示块 · 技巧",
    desc: "最佳实践或效率建议",
    keywords: ["callout", "tip", "jiqiao", "技巧", "提示"],
    tag: "TIP",
    icon: Lightbulb,
    run: (editor) => editor.chain().focus().setCallout({ kind: "tip" }).run(),
  },
  {
    id: "callout-important",
    title: "提示块 · 注意",
    desc: "关键前置条件与重点信息",
    keywords: ["callout", "important", "zhuyi", "注意", "重要"],
    tag: "IMPORTANT",
    icon: AlertCircle,
    run: (editor) => editor.chain().focus().setCallout({ kind: "important" }).run(),
  },
  {
    id: "callout-warning",
    title: "提示块 · 警告",
    desc: "高风险操作或踩坑提醒",
    keywords: ["callout", "warning", "caution", "jinggao", "警告"],
    tag: "WARNING",
    icon: AlertTriangle,
    run: (editor) => editor.chain().focus().setCallout({ kind: "warning" }).run(),
  },
  {
    id: "bullet",
    title: "无序列表",
    desc: "带短横线的要点列表",
    keywords: ["ul", "bullet", "list", "liebiao", "无序", "列表"],
    tag: "LIST",
    icon: List,
    run: (editor) => editor.chain().focus().toggleBulletList().run(),
  },
  {
    id: "ordered",
    title: "有序列表",
    desc: "按步骤编号排列",
    keywords: ["ol", "ordered", "number", "liebiao", "有序", "步骤"],
    tag: "1.2.3",
    icon: ListOrdered,
    run: (editor) => editor.chain().focus().toggleOrderedList().run(),
  },
  {
    id: "task",
    title: "任务清单",
    desc: "可勾选的待办事项",
    keywords: ["todo", "task", "checkbox", "renwu", "任务", "待办"],
    tag: "TODO",
    icon: CheckSquare,
    run: (editor) => editor.chain().focus().toggleTaskList().run(),
  },
  {
    id: "quote",
    title: "引用块",
    desc: "摘录文字或文献段落",
    keywords: ["quote", "blockquote", "yinyong", "引用"],
    tag: "QUOTE",
    icon: Quote,
    run: (editor) => editor.chain().focus().toggleBlockquote().run(),
  },
  {
    id: "code",
    title: "代码块",
    desc: "带语法高亮与语言选择",
    keywords: ["code", "pre", "daima", "代码"],
    tag: "CODE",
    icon: Code2,
    run: (editor) => editor.chain().focus().toggleCodeBlock().run(),
  },
  {
    id: "table",
    title: "表格",
    desc: "插入 3×3 可编辑数据表",
    keywords: ["table", "biaoge", "表格", "数据"],
    tag: "TABLE",
    icon: Table2,
    run: (editor) => editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(),
  },
  {
    id: "hr",
    title: "分割线",
    desc: "1px 水平结构线",
    keywords: ["hr", "divider", "line", "fengexian", "分割线"],
    tag: "RULE",
    icon: Minus,
    run: (editor) => editor.chain().focus().setHorizontalRule().run(),
  },
  {
    id: "image",
    title: "插入图片",
    desc: "从图库选图或上传本地图片",
    keywords: ["img", "image", "photo", "tupian", "图片"],
    tag: "IMG",
    icon: ImagePlus,
    run: (_editor, ctx) => ctx.openMedia(),
  },
  {
    id: "video",
    title: "插入视频",
    desc: "上传视频或粘贴 B站 / YouTube 链接",
    keywords: ["video", "media", "shipin", "视频"],
    tag: "VIDEO",
    icon: Video,
    run: (_editor, ctx) => ctx.openVideo(),
  },
];

type TriggerState = {
  from: number;
  to: number;
  query: string;
  top: number;
  left: number;
};

function detectSlashTrigger(editor: Editor): TriggerState | null {
  const { state, view } = editor;
  const { selection } = state;
  if (!selection.empty) return null;
  if (editor.isActive("codeBlock") || editor.isActive("code")) return null;

  const { $from } = selection;
  if (!$from.parent.isTextblock) return null;

  const blockStart = $from.start();
  const textBefore = state.doc.textBetween(blockStart, $from.pos, "\0", "\0");
  const match = /(?:^|\s)\/([a-zA-Z0-9\u4e00-\u9fa5_-]*)$/.exec(textBefore);
  if (!match) return null;

  const slashOffset = match.index + (match[0].startsWith("/") ? 0 : 1);
  const from = blockStart + slashOffset;
  const to = $from.pos;

  let coords: { left: number; bottom: number; top: number };
  try {
    coords = view.coordsAtPos(to);
  } catch {
    return null;
  }

  const menuWidth = 280;
  const menuHeight = 320;
  const vw = typeof window !== "undefined" ? window.innerWidth : 1200;
  const vh = typeof window !== "undefined" ? window.innerHeight : 800;

  const left = Math.max(12, Math.min(coords.left, vw - menuWidth - 12));
  const openAbove = coords.bottom + menuHeight + 16 > vh && coords.top > menuHeight;
  const top = openAbove ? Math.max(12, coords.top - menuHeight - 8) : coords.bottom + 8;

  return { from, to, query: match[1].toLowerCase(), top, left };
}

export function SlashMenu({
  editor,
  actions,
}: {
  editor: Editor | null;
  actions: SlashActionContext;
}) {
  const [trigger, setTrigger] = useState<TriggerState | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const dismissedAtRef = useRef<number | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const items = useMemo(() => {
    if (!trigger) return [];
    const q = trigger.query;
    if (!q) return SLASH_ITEMS;
    return SLASH_ITEMS.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.desc.toLowerCase().includes(q) ||
        item.tag.toLowerCase().includes(q) ||
        item.keywords.some((k) => k.includes(q)),
    );
  }, [trigger]);

  const triggerRef = useRef(trigger);
  triggerRef.current = trigger;
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const activeIndexRef = useRef(activeIndex);
  activeIndexRef.current = activeIndex;
  const actionsRef = useRef(actions);
  actionsRef.current = actions;

  useEffect(() => {
    if (!editor) return;

    const sync = () => {
      const next = detectSlashTrigger(editor);
      if (!next) {
        dismissedAtRef.current = null;
        setTrigger((prev) => (prev === null ? prev : null));
        return;
      }
      if (dismissedAtRef.current === next.from) return;
      setTrigger((prev) =>
        prev &&
        prev.from === next.from &&
        prev.to === next.to &&
        prev.query === next.query &&
        prev.top === next.top &&
        prev.left === next.left
          ? prev
          : next,
      );
      setActiveIndex(0);
    };

    editor.on("selectionUpdate", sync);
    editor.on("transaction", sync);
    return () => {
      editor.off("selectionUpdate", sync);
      editor.off("transaction", sync);
    };
  }, [editor]);

  useEffect(() => {
    if (!editor) return;
    const dom = editor.view.dom;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing) return;
      const cur = triggerRef.current;
      const list = itemsRef.current;
      if (!cur) return;

      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        dismissedAtRef.current = cur.from;
        setTrigger(null);
        return;
      }

      if (!list.length) return;

      if (e.key === "ArrowDown") {
        e.preventDefault();
        e.stopPropagation();
        setActiveIndex((i) => (i + 1) % list.length);
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        e.stopPropagation();
        setActiveIndex((i) => (i - 1 + list.length) % list.length);
        return;
      }
      if (e.key === "Enter") {
        e.preventDefault();
        e.stopPropagation();
        const chosen = list[activeIndexRef.current] ?? list[0];
        if (chosen) executeItem(chosen, cur);
      }
    };

    // 捕获阶段优先截获回车与方向键，避免被 ProseMirror 优先当作换行处理
    dom.addEventListener("keydown", onKeyDown, true);
    return () => dom.removeEventListener("keydown", onKeyDown, true);
  }, [editor]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const activeEl = menuRef.current?.querySelector<HTMLElement>("[data-active='true']");
    activeEl?.scrollIntoView({ block: "nearest" });
  }, [activeIndex, items.length]);

  function executeItem(item: SlashItem, cur: TriggerState) {
    if (!editor) return;
    editor.chain().focus().deleteRange({ from: cur.from, to: cur.to }).run();
    item.run(editor, actionsRef.current);
    setTrigger(null);
  }

  if (!editor || !trigger) return null;

  return (
    <div
      ref={menuRef}
      role="listbox"
      aria-label="插入块指令"
      style={{ top: trigger.top, left: trigger.left }}
      className="fixed z-50 w-[17.5rem] border border-line-ink bg-bg shadow-[var(--shadow)]"
    >
      <div className="mono flex items-center justify-between border-b border-line bg-surface-2 px-3 py-1.5 text-[0.625rem] tracking-[0.12em] text-muted uppercase">
        <span>插入块</span>
        <span>{trigger.query ? `/${trigger.query}` : "↑↓ 选择 · ↵ 确认"}</span>
      </div>
      <div className="max-h-72 overflow-y-auto p-1">
        {items.length ? (
          items.map((item, idx) => {
            const Icon = item.icon;
            const active = idx === activeIndex;
            return (
              <button
                key={item.id}
                type="button"
                role="option"
                aria-selected={active}
                data-active={active ? "true" : undefined}
                onMouseDown={(e) => e.preventDefault()}
                onMouseEnter={() => setActiveIndex(idx)}
                onClick={() => executeItem(item, trigger)}
                className={cn(
                  "flex w-full items-center gap-2.5 px-2.5 py-2 text-left transition-colors",
                  active ? "bg-surface-2 text-ink" : "text-ink-soft hover:bg-surface",
                )}
              >
                <span
                  className={cn(
                    "inline-flex size-7 shrink-0 items-center justify-center border",
                    active ? "border-accent bg-accent text-white" : "border-line bg-surface text-muted",
                  )}
                >
                  <Icon className="size-3.5" strokeWidth={1.75} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[0.8125rem] font-medium leading-tight">{item.title}</span>
                  <span className="mt-0.5 block truncate text-[0.6875rem] text-muted">{item.desc}</span>
                </span>
                <span className="mono shrink-0 text-[0.5625rem] tracking-[0.1em] text-faint">{item.tag}</span>
              </button>
            );
          })
        ) : (
          <p className="px-3 py-5 text-center text-xs text-muted">没有匹配的块命令</p>
        )}
      </div>
    </div>
  );
}
