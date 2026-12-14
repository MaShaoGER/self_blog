"use client";

import { useState } from "react";
import { useEditorState, type Editor } from "@tiptap/react";
import { BubbleMenu, type BubbleMenuProps } from "@tiptap/react/menus";
import { Bold, Check, Code, Heading2, Heading3, Italic, Link2, Strikethrough, Trash2, X } from "lucide-react";
import { cn } from "@/lib/cn";

const BUBBLE_OPTIONS: BubbleMenuProps["options"] = { placement: "top", offset: 8 };

const shouldShowBubble: NonNullable<BubbleMenuProps["shouldShow"]> = ({ editor, state }) => {
  if (state.selection.empty) return false;
  if (editor.isActive("codeBlock") || editor.isActive("image") || editor.isActive("resourceEmbed")) return false;
  const text = state.doc.textBetween(state.selection.from, state.selection.to, "");
  return text.trim().length > 0;
};

export function BubbleToolbar({ editor }: { editor: Editor | null }) {
  const [linkMode, setLinkMode] = useState(false);
  const [url, setUrl] = useState("");

  const active = useEditorState({
    editor,
    selector: ({ editor: ed }) => ({
      bold: ed?.isActive("bold") ?? false,
      italic: ed?.isActive("italic") ?? false,
      strike: ed?.isActive("strike") ?? false,
      code: ed?.isActive("code") ?? false,
      link: ed?.isActive("link") ?? false,
      h2: ed?.isActive("heading", { level: 2 }) ?? false,
      h3: ed?.isActive("heading", { level: 3 }) ?? false,
    }),
  });

  if (!editor || !active) return null;

  function openLinkEditor() {
    if (!editor) return;
    const current = (editor.getAttributes("link").href as string | undefined) ?? "";
    setUrl(current || "https://");
    setLinkMode(true);
  }

  function applyLink() {
    if (!editor) return;
    const trimmed = url.trim();
    if (!trimmed) {
      editor.chain().focus().unsetLink().run();
    } else {
      const normalized = /^https?:\/\/|^\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
      editor.chain().focus().extendMarkRange("link").setLink({ href: normalized }).run();
    }
    setLinkMode(false);
  }

  return (
    <BubbleMenu
      editor={editor}
      options={BUBBLE_OPTIONS}
      shouldShow={shouldShowBubble}
      className="z-10 border border-line-ink bg-bg shadow-[var(--shadow)]"
    >
      {linkMode ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            applyLink();
          }}
          className="flex items-center gap-1 p-1"
        >
          <input
            type="url"
            autoFocus
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.preventDefault();
                setLinkMode(false);
                editor.commands.focus();
              }
            }}
            placeholder="https://…"
            className="h-7 w-52 border border-line-strong bg-surface px-2 font-mono text-xs text-ink outline-none focus:border-accent"
          />
          <button
            type="submit"
            aria-label="确认链接"
            className="inline-flex size-7 items-center justify-center bg-ink text-bg transition-colors hover:bg-accent hover:text-white"
          >
            <Check className="size-3.5" strokeWidth={2} />
          </button>
          {active.link && (
            <button
              type="button"
              onClick={() => {
                editor.chain().focus().unsetLink().run();
                setLinkMode(false);
              }}
              aria-label="移除链接"
              title="移除链接"
              className="inline-flex size-7 items-center justify-center text-muted transition-colors hover:bg-surface-2 hover:text-accent-ink"
            >
              <Trash2 className="size-3.5" strokeWidth={1.7} />
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setLinkMode(false);
              editor.commands.focus();
            }}
            aria-label="取消"
            className="inline-flex size-7 items-center justify-center text-muted transition-colors hover:bg-surface-2 hover:text-ink"
          >
            <X className="size-3.5" strokeWidth={1.7} />
          </button>
        </form>
      ) : (
        <div className="flex items-center p-0.5">
          <BubbleBtn
            label="加粗"
            active={active.bold}
            onClick={() => editor.chain().focus().toggleBold().run()}
          >
            <Bold className="size-3.5" strokeWidth={2} />
          </BubbleBtn>
          <BubbleBtn
            label="斜体"
            active={active.italic}
            onClick={() => editor.chain().focus().toggleItalic().run()}
          >
            <Italic className="size-3.5" strokeWidth={2} />
          </BubbleBtn>
          <BubbleBtn
            label="删除线"
            active={active.strike}
            onClick={() => editor.chain().focus().toggleStrike().run()}
          >
            <Strikethrough className="size-3.5" strokeWidth={1.9} />
          </BubbleBtn>
          <BubbleBtn
            label="行内代码"
            active={active.code}
            onClick={() => editor.chain().focus().toggleCode().run()}
          >
            <Code className="size-3.5" strokeWidth={2} />
          </BubbleBtn>
          <BubbleBtn label="链接" active={active.link} onClick={openLinkEditor}>
            <Link2 className="size-3.5" strokeWidth={2} />
          </BubbleBtn>
          <span className="mx-0.5 h-4 w-px bg-line" aria-hidden />
          <BubbleBtn
            label="设为章节标题 H2"
            active={active.h2}
            onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
          >
            <Heading2 className="size-3.5" strokeWidth={1.9} />
          </BubbleBtn>
          <BubbleBtn
            label="设为小节标题 H3"
            active={active.h3}
            onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
          >
            <Heading3 className="size-3.5" strokeWidth={1.9} />
          </BubbleBtn>
        </div>
      )}
    </BubbleMenu>
  );
}

function BubbleBtn({
  label,
  active,
  onClick,
  children,
}: {
  label: string;
  active?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={cn(
        "inline-flex size-8 items-center justify-center transition-colors",
        active ? "bg-ink text-bg" : "text-ink-soft hover:bg-surface-2 hover:text-ink",
      )}
    >
      {children}
    </button>
  );
}
