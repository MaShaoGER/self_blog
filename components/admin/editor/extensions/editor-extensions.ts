"use client";

import type { AnyExtension } from "@tiptap/core";
import { CalloutEditor } from "./callout-view";
import { CodeBlockEditor } from "./code-block-view";
import { ImageEditor } from "./image-view";
import { createMarkdownExtensions } from "./markdown-extensions";
import { ResourceEmbedEditor } from "./resource-embed-view";

export function createEditorExtensions(placeholder = "从这里开始写。输入 / 插入标题、提示块、表格、图片或视频…"): AnyExtension[] {
  return createMarkdownExtensions({
    callout: CalloutEditor,
    resourceEmbed: ResourceEmbedEditor,
    codeBlock: CodeBlockEditor,
    image: ImageEditor,
    placeholder,
  });
}
