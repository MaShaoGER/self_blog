import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeHighlight from "rehype-highlight";
import rehypeSlug from "rehype-slug";
import { cn } from "@/lib/cn";
import { CALLOUT_META, normalizeCalloutKind } from "@/shared/callout";
import { CodeToolbar } from "@/components/site/code-block";
import { ImageLightbox } from "@/components/site/lightbox";
import { ResourceEmbed } from "@/components/resources/resource-embed";

type HastNode = {
  type?: string;
  value?: string;
  tagName?: string;
  properties?: Record<string, unknown>;
  position?: { start?: { line?: number } };
  data?: object;
  children?: HastNode[];
};

const RESOURCE_ID = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

/** 语言铭牌：取语义词，认不出时退回 CODE（不把内部别名直接印上去）。 */
const LANG_LABEL: Record<string, string> = {
  bash: "SH",
  shell: "SH",
  sh: "SH",
  zsh: "SH",
  console: "SH",
  powershell: "PS",
  ps1: "PS",
  typescript: "TS",
  ts: "TS",
  tsx: "TSX",
  javascript: "JS",
  js: "JS",
  jsx: "JSX",
  json: "JSON",
  jsonc: "JSON",
  css: "CSS",
  scss: "SCSS",
  less: "LESS",
  html: "HTML",
  xml: "XML",
  svg: "SVG",
  markdown: "MD",
  md: "MD",
  yaml: "YML",
  yml: "YML",
  toml: "TOML",
  python: "PY",
  py: "PY",
  rust: "RS",
  rs: "RS",
  go: "GO",
  java: "JAVA",
  c: "C",
  cpp: "C++",
  csharp: "C#",
  sql: "SQL",
  diff: "DIFF",
  patch: "DIFF",
  nginx: "NGINX",
  dockerfile: "DOCKER",
  makefile: "MAKE",
  ini: "INI",
  plaintext: "TXT",
  text: "TXT",
};

function languageLabel(raw: string | undefined): string {
  if (!raw) return "CODE";
  const key = raw.toLowerCase();
  return LANG_LABEL[key] ?? key.toUpperCase();
}

function textContent(node: HastNode | undefined): string {
  if (!node) return "";
  if (node.type === "text") return node.value ?? "";
  return (node.children ?? []).map(textContent).join("");
}

/**
 * 行号 → 作者写的围栏语言。rehype-highlight 开了 detect，会把无语言代码块
 * 猜成 `language-arduino` 之类；铭牌只认原文里真正写了的那个。
 */
function fenceLanguages(source: string): Map<number, string> {
  const map = new Map<number, string>();
  source.split(/\r?\n/).forEach((line, i) => {
    const match = /^[\s>]*(?:```+|~~~+)[ \t]*([^\s`~]*)/.exec(line);
    // 空串表示作者没写语言：此时不采信 detect 猜出来的结果
    if (match) map.set(i + 1, match[1]);
  });
  return map;
}

const CALLOUT_MARKER = /^\[!(NOTE|TIP|IMPORTANT|WARNING)\](?:\r?\n|$)/i;

function transformCalloutBlockquote(node: HastNode): void {
  const children = node.children;
  if (!children?.length) return;
  const firstIndex = children.findIndex((c) => c.type === "element");
  if (firstIndex === -1) return;
  const firstEl = children[firstIndex];
  if (firstEl.tagName !== "p" || !firstEl.children?.length) return;

  const firstChild = firstEl.children[0];
  if (firstChild.type !== "text" || typeof firstChild.value !== "string") return;

  const match = CALLOUT_MARKER.exec(firstChild.value);
  if (!match) return;

  const kind = normalizeCalloutKind(match[1]);
  const restText = firstChild.value.slice(match[0].length);
  const nextInline = [...firstEl.children];
  if (restText) {
    nextInline[0] = { ...firstChild, value: restText };
  } else {
    nextInline.shift();
    if (nextInline[0]?.type === "element" && nextInline[0].tagName === "br") {
      nextInline.shift();
    }
    if (nextInline[0]?.type === "text" && typeof nextInline[0].value === "string") {
      nextInline[0] = { ...nextInline[0], value: nextInline[0].value.replace(/^\r?\n/, "") };
      if (!nextInline[0].value) nextInline.shift();
    }
  }

  const nextChildren = [...children];
  if (nextInline.length) {
    nextChildren[firstIndex] = { ...firstEl, children: nextInline };
  } else {
    nextChildren.splice(firstIndex, 1);
  }

  const meta = CALLOUT_META[kind];
  const head: HastNode = {
    type: "element",
    tagName: "div",
    properties: { className: ["callout-head"], dataCalloutHead: "true" },
    children: [
      {
        type: "element",
        tagName: "span",
        properties: { className: ["callout-tag"] },
        children: [{ type: "text", value: meta.tag }],
      },
      {
        type: "element",
        tagName: "span",
        properties: { className: ["callout-label"] },
        children: [{ type: "text", value: meta.label }],
      },
    ],
  };

  node.properties = {
    ...node.properties,
    className: ["callout"],
    dataCallout: kind,
  };
  node.children = [head, ...nextChildren];
}

function rehypeCallouts() {
  return (tree: HastNode) => {
    function walk(node: HastNode) {
      if (node.type === "element" && node.tagName === "blockquote") {
        transformCalloutBlockquote(node);
      }
      node.children?.forEach(walk);
    }
    walk(tree);
  };
}

function rehypeCodeBlocks() {
  return (tree: HastNode, file: { toString(): string }) => {
    const fences = fenceLanguages(file.toString());
    if (!fences.size) return;

    function prepare(node: HastNode): string | undefined {
      const line = node.position?.start?.line;
      if (node.tagName === "pre" && line !== undefined) {
        const writtenFenceLanguage = fences.get(line);
        if (writtenFenceLanguage !== undefined) {
          node.data = { ...node.data, writtenFenceLanguage };
        }
        if (writtenFenceLanguage?.toLowerCase() === "resource") {
          const resourceId = textContent(node).trim();
          if (RESOURCE_ID.test(resourceId)) return resourceId;
        }
        return;
      }

      const children = node.children;
      if (!children?.length) return;
      const groups: HastNode[] = [];
      let contentStart = 0;
      children.forEach((child, index) => {
        const resourceId = prepare(child);
        if (resourceId) {
          child.data = { ...child.data, resourceId };
          groups.push(contentGroup(children.slice(contentStart, index)), child);
          contentStart = index + 1;
        }
      });

      // Keep the blocks on either side of a player in separate React
      // fragments so adding a paragraph cannot move the player's iframe.
      if (groups.length) node.children = [...groups, contentGroup(children.slice(contentStart))];
    }

    prepare(tree);
  };
}

function contentGroup(children: HastNode[]): HastNode {
  return { type: "element", tagName: "div", properties: {}, data: { markdownContentGroup: true }, children };
}

/** 取语言名与代码纯文本；语言优先读原文围栏，其次读 highlight 注入的 class。 */
function codeBlockInfo(node: HastNode | undefined) {
  const codeEl = node?.children?.find((child) => child.type === "element" && child.tagName === "code");
  const classes = codeEl?.properties?.className;
  const list = Array.isArray(classes) ? classes : [];
  const langClass = list.find(
    (item): item is string => typeof item === "string" && item.startsWith("language-"),
  );
  const data = node?.data;
  const written = data && "writtenFenceLanguage" in data && typeof data.writtenFenceLanguage === "string"
    ? data.writtenFenceLanguage
    : undefined;
  const fromClass = langClass?.slice("language-".length);
  return {
    // 原文写了空语言（```）时铭牌就是 CODE，不采信 detect 猜出来的语言
    language: written !== undefined ? languageLabel(written || undefined) : languageLabel(fromClass),
    code: textContent(codeEl).replace(/\n$/, ""),
  };
}

function buildMarkdownComponents(desaturate: boolean): Components {
  return {
    a: ({ href, children, ...rest }) => {
      const external = href ? /^https?:\/\//.test(href) : false;
      return (
        <a href={href} {...rest} {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
          {children}
        </a>
      );
    },
    div: ({ node, children, ...rest }) =>
      node?.data && "markdownContentGroup" in node.data ? <>{children}</> : <div {...rest}>{children}</div>,
    pre: ({ node, children, ...rest }) => {
      const data = node?.data;
      if (data && "resourceId" in data && typeof data.resourceId === "string") {
        return <ResourceEmbed key={data.resourceId} id={data.resourceId} />;
      }
      const { language, code } = codeBlockInfo(node);
      return (
        <div className="my-[1.8em]! border border-line-ink">
          <CodeToolbar language={language} code={code} />
          <pre {...rest} className="my-0! border-0!">
            {children}
          </pre>
        </div>
      );
    },
    img: ({ src, alt }) => {
      if (typeof src === "string" && src) {
        const hasMonoHash = /#mono$/i.test(src);
        const cleanSrc = hasMonoHash ? src.slice(0, -5) : src;
        return <ImageLightbox src={cleanSrc} alt={alt ?? ""} desaturate={desaturate || hasMonoHash} />;
      }
      return alt?.startsWith("上传中") ? (
        <span className="block rounded-md border border-dashed border-line px-4 py-6 text-center text-sm text-muted">
          图片上传中…
        </span>
      ) : null;
    },
  };
}

// Keep renderer types stable so live edits preserve mounted resource players.
const markdownComponents = buildMarkdownComponents(false);
const markdownComponentsDesaturated = buildMarkdownComponents(true);

/** Shared by public pages and the live editor preview. Raw HTML stays disabled. */
export function Markdown({
  source,
  className,
  desaturate = false,
}: {
  source: string;
  className?: string;
  desaturate?: boolean;
}) {
  return (
    <div className={cn("article", className)}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[rehypeSlug, rehypeCallouts, [rehypeHighlight, { detect: true, ignoreMissing: true }], rehypeCodeBlocks]}
        components={desaturate ? markdownComponentsDesaturated : markdownComponents}
      >
        {source}
      </ReactMarkdown>
    </div>
  );
}
