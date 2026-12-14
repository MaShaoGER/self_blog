import { Node, mergeAttributes } from "@tiptap/core";
import { TextSelection } from "@tiptap/pm/state";
import { normalizeCalloutKind, type CalloutKind } from "@/shared/callout";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    callout: {
      setCallout: (attrs?: { kind?: CalloutKind }) => ReturnType;
      toggleCallout: (attrs?: { kind?: CalloutKind }) => ReturnType;
      setCalloutKind: (kind: CalloutKind) => ReturnType;
      unsetCallout: () => ReturnType;
      exitCallout: () => ReturnType;
    };
  }
}

const CALLOUT_START = /^[ \t]*>[ \t]*\[!(?:NOTE|TIP|IMPORTANT|WARNING)\]/im;
const CALLOUT_BLOCK =
  /^[ \t]*>[ \t]*\[!(NOTE|TIP|IMPORTANT|WARNING)\][^\n]*(?:\r?\n[ \t]*>[^\n]*)*(?:\r?\n|$)/i;

export const CalloutBase = Node.create({
  name: "callout",
  group: "block",
  content: "block+",
  defining: true,

  addAttributes() {
    return {
      kind: {
        default: "note" satisfies CalloutKind,
        parseHTML: (element) => normalizeCalloutKind(element.getAttribute("data-callout") ?? undefined),
        renderHTML: (attributes) => ({ "data-callout": normalizeCalloutKind(attributes.kind) }),
      },
    };
  },

  parseHTML() {
    return [{ tag: "blockquote[data-callout]" }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["blockquote", mergeAttributes(HTMLAttributes, { class: "callout" }), 0];
  },

  addCommands() {
    return {
      setCallout:
        (attrs) =>
        ({ commands }) =>
          commands.wrapIn(this.name, { kind: normalizeCalloutKind(attrs?.kind) }),
      toggleCallout:
        (attrs) =>
        ({ commands }) =>
          commands.toggleWrap(this.name, { kind: normalizeCalloutKind(attrs?.kind) }),
      setCalloutKind:
        (kind) =>
        ({ commands }) =>
          commands.updateAttributes(this.name, { kind: normalizeCalloutKind(kind) }),
      unsetCallout:
        () =>
        ({ commands }) =>
          commands.lift(this.name),
      exitCallout:
        () =>
        ({ state, dispatch }) => {
          const { $from } = state.selection;
          for (let depth = $from.depth; depth > 0; depth--) {
            if ($from.node(depth).type.name === this.name) {
              const afterPos = $from.after(depth);
              const paragraph = state.schema.nodes.paragraph?.create();
              if (!paragraph) return false;
              if (dispatch) {
                const tr = state.tr.insert(afterPos, paragraph);
                tr.setSelection(TextSelection.create(tr.doc, afterPos + 1));
                dispatch(tr.scrollIntoView());
              }
              return true;
            }
          }
          return false;
        },
    };
  },

  addKeyboardShortcuts() {
    return {
      "Mod-Enter": () => this.editor.commands.exitCallout(),
      Enter: () => {
        const { state, view } = this.editor;
        const { selection } = state;
        if (!selection.empty) return false;
        const { $from } = selection;
        const parentDepth = $from.depth - 1;
        if (parentDepth < 0) return false;
        const parent = $from.node(parentDepth);
        if (parent.type.name !== this.name) return false;

        const isLastChild = $from.index(parentDepth) === parent.childCount - 1;
        const isCurrentEmpty = $from.parent.type.name === "paragraph" && $from.parent.content.size === 0;
        if (!isLastChild || !isCurrentEmpty) return false;

        // 提示块最后一行已经是空行时再按 Enter：删除该空行并在提示块外下方新建普通段落
        if (parent.childCount === 1) {
          return this.editor.commands.lift(this.name);
        }
        const paragraph = state.schema.nodes.paragraph?.create();
        if (!paragraph) return false;
        const emptyNodeFrom = $from.before();
        const emptyNodeTo = $from.after();
        const calloutAfter = $from.after(parentDepth);
        const tr = state.tr.delete(emptyNodeFrom, emptyNodeTo);
        const insertAt = calloutAfter - (emptyNodeTo - emptyNodeFrom);
        tr.insert(insertAt, paragraph);
        tr.setSelection(TextSelection.create(tr.doc, insertAt + 1));
        view.dispatch(tr.scrollIntoView());
        return true;
      },
      Backspace: () => {
        const { selection } = this.editor.state;
        if (!selection.empty) return false;
        const { $from } = selection;
        if ($from.parentOffset !== 0) return false;
        const parentDepth = $from.depth - 1;
        if (parentDepth < 0) return false;
        const parent = $from.node(parentDepth);
        if (parent.type.name !== this.name) return false;
        // 仅当提示块只剩一个空段落时，退格将其还原为普通段落
        if (parent.childCount === 1 && $from.parent.textContent.length === 0) {
          return this.editor.commands.lift(this.name);
        }
        return false;
      },
    };
  },

  markdownTokenName: "callout",

  markdownTokenizer: {
    name: "callout",
    level: "block",
    start(src: string) {
      const idx = src.search(CALLOUT_START);
      return idx;
    },
    tokenize(src, _tokens, lexer) {
      const match = CALLOUT_BLOCK.exec(src);
      if (!match) return;
      const raw = match[0];
      const kind = normalizeCalloutKind(match[1]);

      const lines = raw.replace(/\r\n/g, "\n").split("\n");
      if (lines.length && lines[lines.length - 1] === "") lines.pop();
      const bodyLines = lines.map((line) => line.replace(/^[ \t]*>[ \t]?/, ""));
      // 第一行去掉 [!KIND]，保留其后同一行可能存在的文字
      bodyLines[0] = bodyLines[0].replace(/^\[!(?:NOTE|TIP|IMPORTANT|WARNING)\][ \t]*/i, "");
      if (bodyLines[0] === "" && bodyLines.length > 1) bodyLines.shift();
      const body = bodyLines.join("\n").trimEnd();
      const innerTokens = body ? lexer.blockTokens(body) : [];

      return {
        type: "callout",
        raw,
        kind,
        tokens: innerTokens,
      };
    },
  },

  parseMarkdown: (token, helpers) => {
    const parseBlockChildren = helpers.parseBlockChildren ?? helpers.parseChildren;
    const children = token.tokens?.length ? parseBlockChildren(token.tokens) : [];
    const content = children.length ? children : [helpers.createNode("paragraph", undefined, [])];
    return helpers.createNode("callout", { kind: normalizeCalloutKind(token.kind) }, content);
  },

  renderMarkdown: (node, h) => {
    const kind = normalizeCalloutKind(node.attrs?.kind).toUpperCase();
    const header = `> [!${kind}]`;
    if (!node.content?.length) return header;

    const blocks: string[] = [];
    node.content.forEach((child, index) => {
      const rendered = h.renderChild ? h.renderChild(child, index) : h.renderChildren([child]);
      const quoted = rendered
        .split("\n")
        .map((line) => (line.trim() === "" ? ">" : `> ${line}`))
        .join("\n");
      blocks.push(quoted);
    });

    return `${header}\n${blocks.join("\n>\n")}`;
  },
});
