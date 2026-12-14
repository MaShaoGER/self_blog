"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useEditorState, type Editor } from "@tiptap/react";
import {
  Bold,
  CheckSquare,
  ChevronDown,
  Code,
  Code2,
  Columns2,
  ImagePlus,
  Info,
  Italic,
  Link2,
  List,
  ListOrdered,
  Minus,
  Quote,
  Redo2,
  Rows2,
  Strikethrough,
  Table2,
  Trash2,
  Undo2,
  Video,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { CALLOUT_KINDS, CALLOUT_META, type CalloutKind } from "@/shared/callout";

const CALLOUT_DESC: Record<CalloutKind, { color: string; desc: string }> = {
  note: { color: "bg-ink", desc: "补充背景与一般性说明" },
  tip: { color: "bg-[var(--green)]", desc: "最佳实践或效率技巧" },
  important: { color: "bg-accent", desc: "关键前提或注意事项" },
  warning: { color: "bg-[var(--signal)]", desc: "高风险操作或踩坑提醒" },
};

export function EditorToolbar({
  editor,
  disabled,
  uploads,
  onOpenMedia,
  onOpenVideo,
}: {
  editor: Editor | null;
  disabled: boolean;
  uploads: number;
  onOpenMedia: () => void;
  onOpenVideo: () => void;
}) {
  const [calloutOpen, setCalloutOpen] = useState(false);
  const [menuPos, setMenuPos] = useState<{ top: number; left: number } | null>(null);
  const calloutBtnRef = useRef<HTMLButtonElement>(null);

  const editorState = useEditorState({
    editor,
    selector: ({ editor: ed }) => {
      if (!ed) {
        return {
          heading: "p",
          canUndo: false,
          canRedo: false,
          bold: false,
          italic: false,
          strike: false,
          code: false,
          link: false,
          bulletList: false,
          orderedList: false,
          taskList: false,
          blockquote: false,
          callout: false,
          codeBlock: false,
          table: false,
        };
      }
      return {
        heading: ed.isActive("heading", { level: 1 })
          ? "h1"
          : ed.isActive("heading", { level: 2 })
            ? "h2"
            : ed.isActive("heading", { level: 3 })
              ? "h3"
              : ed.isActive("heading", { level: 4 })
                ? "h4"
                : "p",
        canUndo: ed.can().undo(),
        canRedo: ed.can().redo(),
        bold: ed.isActive("bold"),
        italic: ed.isActive("italic"),
        strike: ed.isActive("strike"),
        code: ed.isActive("code"),
        link: ed.isActive("link"),
        bulletList: ed.isActive("bulletList"),
        orderedList: ed.isActive("orderedList"),
        taskList: ed.isActive("taskList"),
        blockquote: ed.isActive("blockquote"),
        callout: ed.isActive("callout"),
        codeBlock: ed.isActive("codeBlock"),
        table: ed.isActive("table"),
      };
    },
  });

  useEffect(() => {
    if (!calloutOpen) return;
    const close = () => setCalloutOpen(false);
    window.addEventListener("resize", close);
    window.addEventListener("scroll", close, true);
    return () => {
      window.removeEventListener("resize", close);
      window.removeEventListener("scroll", close, true);
    };
  }, [calloutOpen]);

  if (!editor || !editorState) return null;

  function toggleCalloutMenu() {
    if (calloutOpen) {
      setCalloutOpen(false);
      return;
    }
    const btn = calloutBtnRef.current;
    if (btn) {
      const rect = btn.getBoundingClientRect();
      const width = 232;
      const left = Math.max(12, Math.min(rect.left, window.innerWidth - width - 12));
      setMenuPos({ top: rect.bottom + 6, left });
    }
    setCalloutOpen(true);
  }

  function applyHeading(val: string) {
    if (!editor) return;
    if (val === "p") editor.chain().focus().setParagraph().run();
    else if (val === "h1") editor.chain().focus().setHeading({ level: 1 }).run();
    else if (val === "h2") editor.chain().focus().setHeading({ level: 2 }).run();
    else if (val === "h3") editor.chain().focus().setHeading({ level: 3 }).run();
    else if (val === "h4") editor.chain().focus().setHeading({ level: 4 }).run();
  }

  function promptLink() {
    if (!editor) return;
    const prev = (editor.getAttributes("link").href as string | undefined) ?? "";
    const next = window.prompt("输入链接地址（留空则移除链接）", prev || "https://");
    if (next === null) return;
    const trimmed = next.trim();
    if (!trimmed) {
      editor.chain().focus().unsetLink().run();
      return;
    }
    const href = /^https?:\/\/|^\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    editor.chain().focus().extendMarkRange("link").setLink({ href }).run();
  }

  function insertCallout(kind: CalloutKind) {
    if (!editor) return;
    if (editor.isActive("callout")) {
      editor.chain().focus().setCalloutKind(kind).run();
    } else {
      editor.chain().focus().setCallout({ kind }).run();
    }
    setCalloutOpen(false);
  }

  const inTable = !disabled && editorState.table;

  return (
    <div className="sticky top-14 z-10 border-b border-line bg-bg/95 backdrop-blur">
      <div className="mx-auto flex w-full max-w-[54rem] items-center gap-0.5 overflow-x-auto px-3 py-1.5 sm:px-6">
        <ToolBtn
          label="撤销"
          disabled={disabled || !editorState.canUndo}
          onClick={() => editor.chain().focus().undo().run()}
        >
          <Undo2 className="size-4" strokeWidth={1.7} />
        </ToolBtn>
        <ToolBtn
          label="重做"
          disabled={disabled || !editorState.canRedo}
          onClick={() => editor.chain().focus().redo().run()}
        >
          <Redo2 className="size-4" strokeWidth={1.7} />
        </ToolBtn>

        <Divider />

        <label className="sr-only" htmlFor="block-level-select">
          段落级别
        </label>
        <select
          id="block-level-select"
          disabled={disabled}
          value={editorState.heading}
          onChange={(e) => applyHeading(e.target.value)}
          className="h-8 shrink-0 cursor-pointer border border-line-strong bg-surface px-2 text-xs font-medium text-ink outline-none focus:border-accent disabled:cursor-not-allowed disabled:opacity-45"
        >
          <option value="p">正文</option>
          <option value="h1">标题 H1</option>
          <option value="h2">章节 H2</option>
          <option value="h3">小节 H3</option>
          <option value="h4">子标 H4</option>
        </select>

        <Divider />

        <ToolBtn
          label="加粗"
          disabled={disabled}
          active={!disabled && editorState.bold}
          onClick={() => editor.chain().focus().toggleBold().run()}
        >
          <Bold className="size-4" strokeWidth={1.9} />
        </ToolBtn>
        <ToolBtn
          label="斜体"
          disabled={disabled}
          active={!disabled && editorState.italic}
          onClick={() => editor.chain().focus().toggleItalic().run()}
        >
          <Italic className="size-4" strokeWidth={1.9} />
        </ToolBtn>
        <ToolBtn
          label="删除线"
          disabled={disabled}
          active={!disabled && editorState.strike}
          onClick={() => editor.chain().focus().toggleStrike().run()}
        >
          <Strikethrough className="size-4" strokeWidth={1.7} />
        </ToolBtn>
        <ToolBtn
          label="行内代码"
          disabled={disabled}
          active={!disabled && editorState.code}
          onClick={() => editor.chain().focus().toggleCode().run()}
        >
          <Code className="size-4" strokeWidth={1.8} />
        </ToolBtn>
        <ToolBtn
          label="插入链接"
          disabled={disabled}
          active={!disabled && editorState.link}
          onClick={promptLink}
        >
          <Link2 className="size-4" strokeWidth={1.8} />
        </ToolBtn>

        <Divider />

        <ToolBtn
          label="无序列表"
          disabled={disabled}
          active={!disabled && editorState.bulletList}
          onClick={() => editor.chain().focus().toggleBulletList().run()}
        >
          <List className="size-4" strokeWidth={1.7} />
        </ToolBtn>
        <ToolBtn
          label="有序列表"
          disabled={disabled}
          active={!disabled && editorState.orderedList}
          onClick={() => editor.chain().focus().toggleOrderedList().run()}
        >
          <ListOrdered className="size-4" strokeWidth={1.7} />
        </ToolBtn>
        <ToolBtn
          label="任务清单"
          disabled={disabled}
          active={!disabled && editorState.taskList}
          onClick={() => editor.chain().focus().toggleTaskList().run()}
        >
          <CheckSquare className="size-4" strokeWidth={1.7} />
        </ToolBtn>

        <Divider />

        <ToolBtn
          label="引用"
          disabled={disabled}
          active={!disabled && editorState.blockquote}
          onClick={() => editor.chain().focus().toggleBlockquote().run()}
        >
          <Quote className="size-4" strokeWidth={1.7} />
        </ToolBtn>

        <button
          ref={calloutBtnRef}
          type="button"
          disabled={disabled}
          title="插入提示块（高亮说明框）"
          aria-label="插入提示块"
          aria-expanded={calloutOpen}
          onMouseDown={(e) => e.preventDefault()}
          onClick={toggleCalloutMenu}
          className={cn(
            "inline-flex h-8 shrink-0 items-center gap-1 px-2 text-xs transition-colors disabled:cursor-not-allowed disabled:opacity-40",
            !disabled && editorState.callout ? "bg-ink text-bg" : "text-muted hover:bg-surface-2 hover:text-ink",
          )}
        >
          <Info className="size-3.5" strokeWidth={1.8} />
          <span className="max-sm:hidden">提示块</span>
          <ChevronDown className="size-3 opacity-70" />
        </button>

        <ToolBtn
          label="代码块"
          disabled={disabled}
          active={!disabled && editorState.codeBlock}
          onClick={() => editor.chain().focus().toggleCodeBlock().run()}
        >
          <Code2 className="size-4" strokeWidth={1.7} />
        </ToolBtn>
        <ToolBtn
          label="插入表格"
          disabled={disabled}
          active={!disabled && editorState.table}
          onClick={() => editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}
        >
          <Table2 className="size-4" strokeWidth={1.7} />
        </ToolBtn>
        <ToolBtn
          label="分割线"
          disabled={disabled}
          onClick={() => editor.chain().focus().setHorizontalRule().run()}
        >
          <Minus className="size-4" strokeWidth={1.7} />
        </ToolBtn>

        <Divider />

        <button
          type="button"
          onClick={onOpenMedia}
          className="inline-flex h-8 shrink-0 items-center gap-1.5 px-2.5 text-xs text-muted transition-colors hover:bg-surface-2 hover:text-ink"
        >
          <ImagePlus className="size-4" strokeWidth={1.7} />
          <span>图片</span>
        </button>
        <button
          type="button"
          disabled={uploads > 0}
          onClick={(e) => {
            e.currentTarget.focus();
            onOpenVideo();
          }}
          aria-label="插入视频"
          className="inline-flex h-8 shrink-0 items-center gap-1.5 px-2.5 text-xs text-muted transition-colors hover:bg-surface-2 hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Video className="size-4" strokeWidth={1.7} />
          <span>视频</span>
        </button>
      </div>

      {/* 表格上下文工具条：光标进入表格时出现 */}
      {inTable && (
        <div className="border-t border-line bg-surface/75">
          <div className="mx-auto flex w-full max-w-[54rem] items-center gap-1 overflow-x-auto px-3 py-1 sm:px-6">
            <span className="mono mr-1 inline-flex items-center gap-1 text-[0.625rem] tracking-[0.12em] text-muted uppercase">
              <Table2 className="size-3 text-accent" />
              表格
            </span>
            <TableBtn onClick={() => editor.chain().focus().addRowBefore().run()}>
              <Rows2 className="size-3.5" /> 上方插行
            </TableBtn>
            <TableBtn onClick={() => editor.chain().focus().addRowAfter().run()}>
              <Rows2 className="size-3.5" /> 下方插行
            </TableBtn>
            <TableBtn onClick={() => editor.chain().focus().addColumnBefore().run()}>
              <Columns2 className="size-3.5" /> 左侧插列
            </TableBtn>
            <TableBtn onClick={() => editor.chain().focus().addColumnAfter().run()}>
              <Columns2 className="size-3.5" /> 右侧插列
            </TableBtn>
            <TableBtn onClick={() => editor.chain().focus().toggleHeaderRow().run()}>切换表头</TableBtn>
            <Divider />
            <TableBtn onClick={() => editor.chain().focus().deleteRow().run()}>删行</TableBtn>
            <TableBtn onClick={() => editor.chain().focus().deleteColumn().run()}>删列</TableBtn>
            <TableBtn danger onClick={() => editor.chain().focus().deleteTable().run()}>
              <Trash2 className="size-3.5" /> 删表
            </TableBtn>
          </div>
        </div>
      )}

      {/* 提示块下拉菜单：Portal 到 body 以免被 overflow-x-auto 裁切 */}
      {calloutOpen &&
        !disabled &&
        menuPos &&
        typeof document !== "undefined" &&
        createPortal(
          <>
            <div className="fixed inset-0 z-40" onClick={() => setCalloutOpen(false)} aria-hidden />
            <div
              role="menu"
              aria-label="选择提示块类型"
              style={{ top: menuPos.top, left: menuPos.left }}
              className="fixed z-50 w-[14.5rem] border border-line-ink bg-bg p-1 shadow-[var(--shadow)]"
            >
              <p className="mono border-b border-line px-2.5 py-1.5 text-[0.625rem] tracking-[0.12em] text-muted uppercase">
                选择高亮提示框类型
              </p>
              <div className="mt-1 space-y-0.5">
                {CALLOUT_KINDS.map((k) => (
                  <button
                    key={k}
                    type="button"
                    role="menuitem"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => insertCallout(k)}
                    className="flex w-full items-start gap-2.5 px-2.5 py-2 text-left transition-colors hover:bg-surface-2"
                  >
                    <span className={cn("mt-1 h-4 w-1 shrink-0", CALLOUT_DESC[k].color)} aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-2 text-xs font-medium text-ink">
                        <span>{CALLOUT_META[k].label}</span>
                        <span className="mono text-[0.625rem] text-muted">{CALLOUT_META[k].tag}</span>
                      </span>
                      <span className="mt-0.5 block text-[0.6875rem] text-muted">{CALLOUT_DESC[k].desc}</span>
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </>,
          document.body,
        )}
    </div>
  );
}

function Divider() {
  return <span className="mx-1 h-4 w-px shrink-0 bg-line" aria-hidden />;
}

function ToolBtn({
  label,
  active,
  disabled,
  onClick,
  children,
}: {
  label: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={cn(
        "inline-flex size-8 shrink-0 items-center justify-center transition-colors disabled:cursor-not-allowed disabled:opacity-35",
        active ? "bg-ink text-bg" : "text-muted hover:bg-surface-2 hover:text-ink",
      )}
    >
      {children}
    </button>
  );
}

function TableBtn({
  danger,
  onClick,
  children,
}: {
  danger?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={cn(
        "inline-flex h-7 shrink-0 items-center gap-1 px-2 text-xs transition-colors",
        danger ? "text-accent-ink hover:bg-accent-soft/60" : "text-ink-soft hover:bg-surface-2 hover:text-ink",
      )}
    >
      {children}
    </button>
  );
}
