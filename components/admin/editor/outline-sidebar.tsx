"use client";

import type { Editor } from "@tiptap/react";
import { X } from "lucide-react";
import { cn } from "@/lib/cn";

export type OutlineItem = {
  pos: number;
  level: 1 | 2 | 3;
  text: string;
};

export function extractEditorOutline(editor: Editor | null): OutlineItem[] {
  if (!editor) return [];
  const list: OutlineItem[] = [];
  editor.state.doc.descendants((node, pos) => {
    if (node.type.name === "heading") {
      const level = Number(node.attrs.level);
      if (level === 1 || level === 2 || level === 3) {
        const text = node.textContent.trim();
        if (text) list.push({ pos, level, text });
      }
    }
  });
  return list;
}

export function OutlineSidebar({
  open,
  items,
  onSelect,
  onClose,
}: {
  open: boolean;
  items: OutlineItem[];
  onSelect: (pos: number) => void;
  onClose: () => void;
}) {
  if (!open) return null;

  let h2Index = 0;

  return (
    <>
      <div className="fixed inset-0 z-30 bg-ink/20 xl:hidden" onClick={onClose} aria-hidden />
      <aside
        id="post-outline"
        aria-label="文章大纲"
        className="fixed inset-y-0 left-0 z-40 flex w-[16.5rem] flex-col border-r border-line-strong bg-surface shadow-[var(--shadow)] xl:sticky xl:top-14 xl:z-0 xl:h-[calc(100dvh-3.5rem)] xl:shrink-0 xl:border-line xl:shadow-none"
      >
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <div>
            <p className="mono text-[0.625rem] tracking-[0.14em] text-muted uppercase">INDEX // 大纲</p>
            <p className="mt-0.5 text-xs text-faint">{items.length ? `${items.length} 个标题` : "暂无章节"}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭大纲"
            className="inline-flex size-8 items-center justify-center text-muted transition-colors hover:bg-surface-2 hover:text-ink"
          >
            <X className="size-4" strokeWidth={1.7} />
          </button>
        </div>

        <nav aria-label="章节跳转" className="flex-1 overflow-y-auto px-2 py-3">
          {items.length ? (
            <ul className="space-y-0.5">
              {items.map((item) => {
                const indexTag = item.level === 2 ? String(++h2Index).padStart(2, "0") : null;
                return (
                  <li key={`${item.pos}-${item.level}`}>
                    <button
                      type="button"
                      onClick={() => onSelect(item.pos)}
                      className={cn(
                        "flex w-full items-baseline gap-2 px-2.5 py-1.5 text-left text-[0.8125rem] leading-snug text-ink-soft transition-colors hover:bg-surface-2 hover:text-ink",
                        item.level === 1 && "font-semibold text-ink",
                        item.level === 3 && "pl-7 text-xs text-muted",
                      )}
                    >
                      {indexTag && <span className="mono shrink-0 text-[0.625rem] text-accent">{indexTag}</span>}
                      <span className="truncate">{item.text}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="px-2.5 py-6 text-xs leading-relaxed text-muted">
              在正文中添加 H1–H3 标题后，大纲会实时出现在这里。
            </p>
          )}
        </nav>
      </aside>
    </>
  );
}
