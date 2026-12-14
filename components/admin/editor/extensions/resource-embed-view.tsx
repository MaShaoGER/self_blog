"use client";

import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from "@tiptap/react";
import { Film, Trash2 } from "lucide-react";
import { ResourceEmbed } from "@/components/resources/resource-embed";
import { ResourceEmbedBase } from "./resource-embed-node";

function ResourceEmbedNodeView({ node, deleteNode, selected }: NodeViewProps) {
  const id = typeof node.attrs.id === "string" ? node.attrs.id : "";

  return (
    <NodeViewWrapper
      as="div"
      contentEditable={false}
      className="my-6 border border-line-ink bg-surface/60"
      data-selected={selected ? "true" : undefined}
    >
      <div className="mono flex min-h-9 items-center justify-between border-b border-line-ink bg-surface-2 px-3 text-[0.6875rem] tracking-[0.1em] text-muted uppercase">
        <span className="flex items-center gap-2 text-ink">
          <Film className="size-3.5 text-accent" strokeWidth={1.8} />
          <span>MEDIA // VIDEO</span>
          <span className="text-faint">{id.slice(0, 8)}</span>
        </span>
        <button
          type="button"
          onClick={() => deleteNode()}
          className="inline-flex h-7 items-center gap-1 px-2 text-muted transition-colors hover:bg-bg hover:text-accent-ink"
          aria-label="移除视频块"
        >
          <Trash2 className="size-3.5" strokeWidth={1.7} />
          <span>移除</span>
        </button>
      </div>
      <div className="px-4 py-1">
        {id ? <ResourceEmbed id={id} /> : <p className="py-4 text-sm text-muted">无效的视频资源编号</p>}
      </div>
    </NodeViewWrapper>
  );
}

export const ResourceEmbedEditor = ResourceEmbedBase.extend({
  addNodeView() {
    return ReactNodeViewRenderer(ResourceEmbedNodeView);
  },
});
