import { SiteFooter } from "@/components/site/site-footer";
import { SiteHeader } from "@/components/site/site-header";
import { PageTransition } from "@/components/site/page-transition";
import { SiteToolsProvider } from "@/components/site/site-tools";
import { entryNo } from "@/components/site/post-index";
import { dateParts } from "@/components/site/num-text";
import { getLivePosts } from "@/lib/posts";
import { getSettings } from "@/lib/settings";

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const [s, posts] = await Promise.all([getSettings(), getLivePosts()]);
  const years = posts.length ? [...new Set(posts.map((p) => dateParts(p.date).year))].sort() : [];
  const latest = posts[0];
  const latestDate = latest ? dateParts(latest.date) : null;
  const telemetry = {
    postCount: posts.length,
    totalWords: posts.reduce((n, p) => n + p.wordCount, 0),
    span: years.length ? `${years[0]}–${years.at(-1)}` : "———",
    latestDate: latestDate ? `${latestDate.year}.${latestDate.month}.${latestDate.day}` : "—",
    latestTitle: latest?.title ?? "",
  };
  const commandPosts = posts.map((p, idx) => ({
    slug: p.slug,
    title: p.title,
    tags: p.tags,
    date: p.date,
    readingTime: p.readingTime,
    no: entryNo(idx, posts.length),
  }));

  return (
    <SiteToolsProvider posts={commandPosts} navigation={s.navigation}>
      <a
        href="#main"
        className="keybtn no-print sr-only z-50 focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        跳到正文
      </a>
      <SiteHeader title={s.title} tagline={s.tagline} navigation={s.navigation} brandPrefix={s.footer.brandPrefix} />
      <main id="main" className="relative flex-1">
        <PageTransition>{children}</PageTransition>
      </main>
      <SiteFooter title={s.title} author={s.author} navigation={s.navigation} footer={s.footer} telemetry={telemetry} />
    </SiteToolsProvider>
  );
}
