import { Node, mergeAttributes } from "@tiptap/core";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    resourceEmbed: {
      insertResourceEmbed: (id: string) => ReturnType;
    };
  }
}

const RESOURCE_ID = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const RESOURCE_BLOCK =
  /^[ \t]*(?:```+|~~~+)[ \t]*resource[ \t]*\r?\n[ \t]*([a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})[ \t]*\r?\n[ \t]*(?:```+|~~~+)[ \t]*(?:\r?\n|$)/i;
const RESOURCE_START = /^[ \t]*(?:```+|~~~+)[ \t]*resource[ \t]*$/im;

export const ResourceEmbedBase = Node.create({
  name: "resourceEmbed",
  group: "block",
  atom: true,
  selectable: true,
  draggable: true,

  addAttributes() {
    return {
      id: {
        default: "",
        parseHTML: (element) => element.getAttribute("data-resource-id") ?? "",
        renderHTML: (attributes) => ({ "data-resource-id": String(attributes.id ?? "") }),
      },
    };
  },

  parseHTML() {
    return [{ tag: "div[data-resource-id]" }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["div", mergeAttributes(HTMLAttributes, { class: "resource-embed-node" })];
  },

  addCommands() {
    return {
      insertResourceEmbed:
        (id: string) =>
        ({ commands }) => {
          const clean = id.trim();
          if (!RESOURCE_ID.test(clean)) return false;
          return commands.insertContent({ type: this.name, attrs: { id: clean } });
        },
    };
  },

  markdownTokenName: "resourceEmbed",

  markdownTokenizer: {
    name: "resourceEmbed",
    level: "block",
    start(src: string) {
      return src.search(RESOURCE_START);
    },
    tokenize(src) {
      const match = RESOURCE_BLOCK.exec(src);
      if (!match) return;
      return {
        type: "resourceEmbed",
        raw: match[0],
        resourceId: match[1],
      };
    },
  },

  parseMarkdown: (token, helpers) => {
    const id = typeof token.resourceId === "string" ? token.resourceId : "";
    return helpers.createNode("resourceEmbed", { id });
  },

  renderMarkdown: (node) => {
    const id = typeof node.attrs?.id === "string" ? node.attrs.id.trim() : "";
    return `\`\`\`resource\n${id}\n\`\`\``;
  },
});
