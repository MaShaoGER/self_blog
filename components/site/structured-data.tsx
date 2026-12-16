import { headers } from "next/headers";
import { siteUrl } from "@/lib/env";
import type { PostMeta, SiteSettings } from "@/lib/types";

export function shareImage(post: PostMeta): string {
  const base = siteUrl();
  if (post.cover) {
    try {
      const image = new URL(post.cover, base);
      if (["http:", "https:"].includes(image.protocol) && !image.username && !image.password) return image.href;
    } catch { /* 旧文章可能没有可用封面。 */ }
  }
  return `${base}/api/share/${post.slug}`;
}

export async function StructuredData({ site, post }: { site: SiteSettings; post?: PostMeta }) {
  const base = siteUrl();
  const author = { "@type": "Person", name: site.author, url: `${base}/about` };
  const data = {
    "@context": "https://schema.org",
    author,
    inLanguage: "zh-CN",
    ...(post ? {
      "@type": "BlogPosting",
      headline: post.title,
      description: post.excerpt,
      mainEntityOfPage: `${base}/posts/${post.slug}`,
      image: shareImage(post),
      datePublished: post.date,
      dateModified: post.updated ?? post.date,
      keywords: post.tags,
    } : {
      "@type": "WebSite",
      name: site.title,
      description: site.description,
      url: `${base}/`,
    }),
  };
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return <script type="application/ld+json" nonce={nonce}
    dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />;
}
