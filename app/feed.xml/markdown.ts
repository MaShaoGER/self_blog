import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkRehype from "remark-rehype";
import rehypeStringify from "rehype-stringify";
import remarkGfm from "remark-gfm";
import { canAccessStoredVideo, getResource, ResourcesDataError } from "@/lib/resources";

type Node = {
  type: string;
  tagName?: string;
  value?: string;
  properties?: Record<string, unknown>;
  children?: Node[];
};

async function anonymouslyVisible(check: () => Promise<unknown>): Promise<boolean> {
  try {
    return Boolean(await check());
  } catch (error) {
    if (error instanceof ResourcesDataError) return false;
    throw error;
  }
}

async function isPrivateTarget(url: URL, article: URL): Promise<boolean> {
  if (url.host !== article.host) return false;
  let path: string;
  try {
    path = decodeURIComponent(url.pathname);
  } catch {
    return true;
  }
  const resource = /^\/resources\/([^/]+)\/?$/.exec(path);
  if (resource) return !(await anonymouslyVisible(() => getResource(resource[1])));
  if (/^\/uploads\/videos\//.test(path)) {
    return !(await anonymouslyVisible(() => canAccessStoredVideo(path, false)));
  }
  return /^\/api\/resources(?:\/|$)/.test(path);
}

function feedUrl(raw: string, article: URL, image: boolean): URL | undefined {
  try {
    const url = new URL(raw, article);
    if (url.username || url.password) return;
    if (url.protocol === "https:" || url.protocol === "http:") return url;
    if (!image && (url.protocol === "mailto:" || url.protocol === "tel:")) return url;
  } catch {
    return;
  }
}

export async function renderFeedMarkdown(source: string, link: string): Promise<string> {
  const article = new URL(link);

  async function prepare(node: Node): Promise<Node | null> {
    if (node.tagName === "pre") {
      const code = node.children?.[0];
      const classes = code?.properties?.className;
      if (Array.isArray(classes) && classes.some((name) => /^language-resource$/i.test(name))) {
        const id = code?.children?.[0]?.value?.trim();
        if (!id || !(await anonymouslyVisible(() => getResource(id)))) return null;
        return {
          type: "element",
          tagName: "p",
          properties: {},
          children: [{
            type: "element",
            tagName: "a",
            properties: { href: new URL(`/resources/${encodeURIComponent(id)}`, article).href },
            children: [{ type: "text", value: "在网站上查看资源" }],
          }],
        };
      }
    }

    const image = node.tagName === "img";
    const attribute = image ? "src" : "href";
    const properties = node.properties;
    const raw = properties?.[attribute];
    if (properties && typeof raw === "string") {
      const url = raw ? feedUrl(image ? raw.replace(/#mono$/i, "") : raw, article, image) : undefined;
      if (url && await isPrivateTarget(url, article)) return null;
      if (url) properties[attribute] = url.href;
      else delete properties[attribute];
      if (image) {
        if (!url) return { type: "text", value: String(properties.alt ?? "") };
        properties.loading = "lazy";
      }
    }

    if (node.children) {
      node.children = (await Promise.all(node.children.map(prepare))).filter((child) => child !== null);
    }
    return node;
  }

  const result = await unified()
    .use(remarkParse)
    .use(remarkGfm)
    .use(remarkRehype)
    .use(() => async (tree) => { await prepare(tree); })
    .use(rehypeStringify)
    .process(source);
  return String(result);
}
