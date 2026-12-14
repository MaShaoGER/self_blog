"use client";

import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from "@tiptap/react";
import { Trash2 } from "lucide-react";
import { ImageBase } from "./image-node";

function ImageNodeView({ node, updateAttributes, deleteNode, selected }: NodeViewProps) {
  const src = typeof node.attrs.src === "string" ? node.attrs.src : "";
  const alt = typeof node.attrs.alt === "string" ? node.attrs.alt : "";

  return (
    <NodeViewWrapper as="figure" contentEditable={false} className="group relative my-6">
      <div className="relative border border-line-ink bg-surface">
        {src ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={src}
            alt={alt}
            className="my-0! block max-h-[34rem] w-full border-0! object-contain"
          />
        ) : (
          <div className="flex h-36 items-center justify-center text-sm text-muted">
            {alt || "图片上传中…"}
          </div>
        )}
        <button
          type="button"
          onClick={() => deleteNode()}
          aria-label="移除图片"
          title="移除图片"
          className={
            selected
              ? "absolute top-2 right-2 inline-flex size-8 items-center justify-center border border-line-ink bg-bg/95 text-accent-ink transition-opacity"
              : "absolute top-2 right-2 inline-flex size-8 items-center justify-center border border-line-ink bg-bg/95 text-muted opacity-0 transition-opacity group-hover:opacity-100 hover:text-accent-ink"
          }
        >
          <Trash2 className="size-3.5" strokeWidth={1.7} />
        </button>
      </div>
      <div className="flex items-center gap-2 border-x border-b border-line bg-surface/60 px-2.5 py-1.5">
        <span className="mono shrink-0 text-[0.6875rem] tracking-[0.08em] text-muted uppercase">FIG.</span>
        <input
          type="text"
          value={alt}
          onChange={(e) => updateAttributes({ alt: e.target.value })}
          placeholder="填写图片说明（可选，用于辅助阅读与图注）"
          className="min-w-0 flex-1 bg-transparent text-xs text-ink-soft outline-none placeholder:text-faint"
        />
      </div>
    </NodeViewWrapper>
  );
}

export const ImageEditor = ImageBase.extend({
  addNodeView() {
    return ReactNodeViewRenderer(ImageNodeView);
  },
});
