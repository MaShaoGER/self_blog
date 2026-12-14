"use client";

import { NodeViewContent, NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from "@tiptap/react";
import { CornerDownLeft, Trash2 } from "lucide-react";
import { cn } from "@/lib/cn";
import { CALLOUT_KINDS, CALLOUT_META, normalizeCalloutKind } from "@/shared/callout";
import { CalloutBase } from "./callout";

function CalloutNodeView({ editor, node, getPos, updateAttributes, deleteNode }: NodeViewProps) {
  const kind = normalizeCalloutKind(node.attrs.kind as string | undefined);
  const meta = CALLOUT_META[kind];

  function jumpBelow() {
    const pos = typeof getPos === "function" ? getPos() : undefined;
    if (typeof pos !== "number") {
      editor.commands.exitCallout();
      return;
    }
    const afterPos = pos + node.nodeSize;
    editor
      .chain()
      .focus()
      .insertContentAt(afterPos, { type: "paragraph" })
      .setTextSelection(afterPos + 1)
      .run();
  }

  return (
    <NodeViewWrapper as="blockquote" className="callout" data-callout={kind}>
      <div className="callout-head" contentEditable={false}>
        <span className="callout-tag">
          {meta.tag}
          <span className="font-normal text-muted">· {meta.label}</span>
        </span>
        <div className="flex items-center gap-1.5">
          <div role="group" aria-label="提示块类型" className="flex items-center border border-line bg-bg p-0.5">
            {CALLOUT_KINDS.map((k) => (
              <button
                key={k}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => updateAttributes({ kind: k })}
                className={cn(
                  "px-1.5 py-0.5 text-[0.625rem] leading-none tracking-[0.08em] transition-colors",
                  kind === k ? "bg-ink text-bg" : "text-muted hover:text-ink",
                )}
                title={CALLOUT_META[k].label}
              >
                {CALLOUT_META[k].label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={jumpBelow}
            className="inline-flex h-6 items-center gap-1 border border-line bg-bg px-1.5 text-[0.625rem] text-muted transition-colors hover:border-line-strong hover:text-ink"
            title="跳出提示块并在下方继续写正文（也可在空行按回车退出）"
          >
            <CornerDownLeft className="size-3" strokeWidth={1.7} />
            <span className="max-sm:hidden">跳出写正文</span>
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => deleteNode()}
            className="inline-flex size-6 items-center justify-center text-muted transition-colors hover:bg-bg hover:text-accent-ink"
            aria-label="删除提示块"
            title="删除提示块"
          >
            <Trash2 className="size-3.5" strokeWidth={1.7} />
          </button>
        </div>
      </div>
      <NodeViewContent className="callout-body" />
    </NodeViewWrapper>
  );
}

export const CalloutEditor = CalloutBase.extend({
  addNodeView() {
    return ReactNodeViewRenderer(CalloutNodeView);
  },
});
