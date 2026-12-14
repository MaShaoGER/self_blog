import type { AnyExtension } from "@tiptap/core";
import Placeholder from "@tiptap/extension-placeholder";
import { TableKit } from "@tiptap/extension-table";
import TaskItem from "@tiptap/extension-task-item";
import TaskList from "@tiptap/extension-task-list";
import { Markdown } from "@tiptap/markdown";
import StarterKit from "@tiptap/starter-kit";
import { CalloutBase } from "./callout";
import { CodeBlockBase } from "./code-block-node";
import { ImageBase } from "./image-node";
import { ResourceEmbedBase } from "./resource-embed-node";

export type ExtensionOverrides = {
  callout?: AnyExtension;
  resourceEmbed?: AnyExtension;
  codeBlock?: AnyExtension;
  image?: AnyExtension;
  placeholder?: string;
};

/**
 * 构建支持无损 Markdown 双向解析与序列化的核心扩展集合。
 * 默认不绑定 React NodeView，便于在 Node 测试环境直接校验往返保真度。
 */
export function createMarkdownExtensions(overrides: ExtensionOverrides = {}): AnyExtension[] {
  const extensions: AnyExtension[] = [
    StarterKit.configure({
      codeBlock: false,
      underline: false,
      link: {
        openOnClick: false,
        autolink: true,
        defaultProtocol: "https",
      },
    }),
    Markdown.configure({
      markedOptions: { gfm: true, breaks: false },
    }),
    overrides.codeBlock ?? CodeBlockBase,
    overrides.callout ?? CalloutBase,
    overrides.resourceEmbed ?? ResourceEmbedBase,
    overrides.image ?? ImageBase,
    TableKit.configure({
      table: { resizable: false },
    }),
    TaskList,
    TaskItem.configure({ nested: true }),
  ];

  if (overrides.placeholder !== undefined) {
    extensions.push(
      Placeholder.configure({
        showOnlyCurrent: true,
        includeChildren: true,
        placeholder: ({ editor, node, pos }) => {
          if (node.type.name === "heading") return "输入标题…";
          if (node.type.name === "paragraph") {
            const $pos = editor.state.doc.resolve(pos);
            for (let d = $pos.depth; d > 0; d--) {
              const parentName = $pos.node(d).type.name;
              if (parentName === "callout") return "输入提示说明（空行按回车退出提示块）…";
              if (parentName === "tableCell" || parentName === "tableHeader") return "";
            }
            return overrides.placeholder!;
          }
          return "";
        },
      }),
    );
  }

  return extensions;
}
