"use client";

import { useState } from "react";
import { NodeViewContent, NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from "@tiptap/react";
import { Check, Copy, Trash2 } from "lucide-react";
import { cn } from "@/lib/cn";
import { CODE_LANGUAGES, CodeBlockBase } from "./code-block-node";

function CodeBlockNodeView({ node, updateAttributes, deleteNode }: NodeViewProps) {
  const language = typeof node.attrs.language === "string" ? node.attrs.language : "";
  const [copied, setCopied] = useState(false);

  async function copyCode() {
    const text = node.textContent;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // 忽略剪贴板权限错误
    }
  }

  return (
    <NodeViewWrapper as="div" className="my-6 border border-line-ink">
      <div
        contentEditable={false}
        className="mono flex min-h-10 select-none items-center justify-between border-b border-line-ink bg-surface-2 px-2.5"
      >
        <label className="flex items-center gap-2">
          <span aria-hidden className="size-1.5 shrink-0 bg-accent" />
          <span className="sr-only">代码语言</span>
          <select
            value={language}
            onChange={(e) => updateAttributes({ language: e.target.value || null })}
            className="h-7 cursor-pointer border border-line-strong bg-bg px-2 font-mono text-[0.6875rem] tracking-[0.06em] text-ink outline-none focus:border-accent"
          >
            {CODE_LANGUAGES.map((lang) => (
              <option key={lang.value || "plain"} value={lang.value}>
                {lang.label}
              </option>
            ))}
            {language && !CODE_LANGUAGES.some((l) => l.value === language) && (
              <option value={language}>{language.toUpperCase()}</option>
            )}
          </select>
        </label>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => void copyCode()}
            className={cn(
              "inline-flex h-7 items-center gap-1 px-2 text-[0.6875rem] tracking-[0.08em] uppercase transition-colors",
              copied ? "bg-bg text-ink" : "text-muted hover:bg-bg hover:text-ink",
            )}
          >
            {copied ? <Check className="size-3.5 text-green" strokeWidth={1.8} /> : <Copy className="size-3.5" strokeWidth={1.7} />}
            <span>{copied ? "已复制" : "复制"}</span>
          </button>
          <button
            type="button"
            onClick={() => deleteNode()}
            className="inline-flex size-7 items-center justify-center text-muted transition-colors hover:bg-bg hover:text-accent-ink"
            aria-label="删除代码块"
            title="删除代码块"
          >
            <Trash2 className="size-3.5" strokeWidth={1.7} />
          </button>
        </div>
      </div>

      <pre className="my-0! border-0!">
        <code className={language ? `language-${language}` : undefined}>
          <NodeViewContent />
        </code>
      </pre>
    </NodeViewWrapper>
  );
}

export const CodeBlockEditor = CodeBlockBase.extend({
  addNodeView() {
    return ReactNodeViewRenderer(CodeBlockNodeView);
  },
});
