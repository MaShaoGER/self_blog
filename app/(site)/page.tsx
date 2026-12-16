import { StructuredData } from "@/components/site/structured-data";
import Link from "next/link";
import { getLivePosts } from "@/lib/posts";
import { readProjects } from "@/lib/projects";
import { getSettings } from "@/lib/settings";
import { CountUp } from "@/components/site/count-up";
import { HomeChassis } from "@/components/site/home-chassis";
import { DeckKnob, DeckScreen, HomeDeckProvider, HomePostIndex } from "@/components/site/home-deck";
import { SignalScope } from "@/components/site/signal-scope";
import { ScaleTrigger } from "@/components/site/site-tools";
import { Barcode, NoMark, Ruler } from "@/components/ui/marks";
import { SilkStrip } from "@/components/ui/hardware";
import { SpecSticker } from "@/components/ui/spec-sticker";
import { dateParts } from "@/components/site/num-text";

export const dynamic = "force-dynamic";

/**
 * 首页 = 铭牌 + 目录。
 * 版式：站名铭牌（左）/ 状态块（右）→ 精选 → 目录参数表。
 */
export default async function HomePage() {
  const [posts, s, projects] = await Promise.all([getLivePosts(), getSettings(), readProjects()]);
  const h = s.homepage;
  // 首页只露前三项；没有数据时整块不渲染。
  const projectTeaser = projects.slice(0, 3);
  const featured = posts.find((p) => p.featured);
  const latest = posts[0];
  const years = posts.length ? [...new Set(posts.map((p) => dateParts(p.date).year))].sort() : [];
  const span = years.length ? `${years[0]}–${years.at(-1)}` : "———";
  const lastUpdate = latest ? dateParts(latest.date) : null;
  const words = posts.reduce((n, p) => n + p.wordCount, 0);

  return (
    <HomeDeckProvider posts={posts}>
    <StructuredData site={s} />
    <div className="sheet [&_p]:[overflow-wrap:anywhere] [&_h1]:[overflow-wrap:anywhere] [&_h2]:[overflow-wrap:anywhere] [&_dt]:[overflow-wrap:anywhere] [&_dd]:[overflow-wrap:anywhere] [&_aside_span]:[overflow-wrap:anywhere]">
      {/* 铭牌 */}
      <section
        aria-labelledby="masthead"
        className="wrap boot grid gap-y-9 pt-10 pb-8 md:grid-cols-[minmax(0,1fr)_18rem] md:gap-x-10 lg:grid-cols-[minmax(0,1fr)_19.5rem] lg:gap-x-12 lg:pt-14 lg:pb-10"
      >
        <div className="min-w-0">
          <div className="mono mb-5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.625rem] tracking-[0.14em] text-muted uppercase">
            <NoMark prefix={h.establishedPrefix} value={h.establishedYear} className="min-w-0 max-w-full whitespace-normal [overflow-wrap:anywhere] text-faint" />
            <span aria-hidden className="text-faint">
              /
            </span>
            <span className="min-w-0 [overflow-wrap:anywhere]">{h.categoryLine}</span>
          </div>

          <h1 id="masthead" className="display boot-overprint text-[clamp(2.75rem,10vw,6rem)] leading-[0.9]">
            {s.title}
          </h1>

          <p className="mono mt-3 text-[0.6875rem] tracking-[0.2em] text-accent uppercase">
            {h.identityPrefix} / {s.author}
          </p>

          <p className="mt-5 max-w-[46ch] text-[1.0625rem] leading-relaxed text-ink-soft">{s.description}</p>

          <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
            <Link href={latest ? `/posts/${latest.slug}` : "/archive"} className="keybtn keybtn-safety max-w-full">
              <span className="min-w-0 [overflow-wrap:anywhere]">{h.latestLabel}</span>
              <span aria-hidden>→</span>
            </Link>
            <Link
              href="/archive"
              className="link-underline mono min-w-0 max-w-full [overflow-wrap:anywhere] text-[0.6875rem] tracking-[0.08em] text-muted uppercase"
            >
              {h.archiveLabel} {String(posts.length).padStart(2, "0")} {h.archiveCountUnit}
            </Link>
            <SpecSticker
              code={h.statusRevision}
              label={`${String(posts.length).padStart(2, "0")} ${h.statusEntries}`}
              className="hidden lg:inline-flex"
            />
          </div>
        </div>

        {/* 状态块：金属面板 + 荧光屏 + 信号监测仪 + 可拧动螺丝彩蛋。这是首页唯一的写实区域。 */}
        <aside className="min-w-0">
          <HomeChassis postCount={posts.length} totalWords={words}>
            <SilkStrip className="mb-3 max-w-full [overflow-wrap:anywhere]">{h.statusTitle}</SilkStrip>

            <DeckScreen online={h.statusOnline} entries={h.statusEntries} />

            <SignalScope />

            <dl className="mt-3 space-y-1.5">
              {[
                { id: "archive", k: h.statusArchive, v: span },
                { id: "words", k: h.statusWords, v: <CountUp value={words} format="comma" /> },
                { id: "updated", k: h.statusUpdated, v: lastUpdate ? `${lastUpdate.year}.${lastUpdate.month}.${lastUpdate.day}` : "—" },
              ].map((row) => (
                <div key={row.id} className="flex items-baseline justify-between gap-3">
                  <dt className="mono min-w-0 text-[0.625rem] tracking-[0.12em] uppercase opacity-70">{row.k}</dt>
                  <dd className="mono shrink-0 text-[0.6875rem] tracking-[0.06em] tabular-nums">{row.v}</dd>
                </div>
              ))}
            </dl>

            {/* 旋钮：按分类筛选下方目录 */}
            <div
              className="mt-4 flex items-center justify-between gap-3 border-t pt-3.5"
              style={{ borderColor: "var(--metal-line)" }}
            >
              <DeckKnob />
              <div className="min-w-0 shrink-0 text-right">
                <span className="mono block text-[0.625rem] tracking-[0.16em] uppercase opacity-70">{h.statusRevision}</span>
                <ScaleTrigger label={h.statusScale} className="mt-0.5 ml-auto" />
              </div>
            </div>
          </HomeChassis>

          <div className="mt-4">
            <Ruler className="text-line-strong" ticks={26} />
            <div className="mt-2 flex items-end justify-between gap-3">
              <span className="mono min-w-0 text-[0.625rem] tracking-[0.14em] text-faint uppercase">{h.statusSerial}</span>
              <Barcode value={`${h.identityPrefix}/${s.author}/${posts.length}`} className="h-6 w-24 shrink-0 text-ink/60" />
            </div>
          </div>
        </aside>
      </section>

      {/* 精选 */}
      {featured && (
        <section aria-labelledby="featured-title" className="wrap view-reveal border-b border-line py-8 lg:py-10">
          <div className="grid gap-4 md:grid-cols-[9rem_minmax(0,1fr)] md:gap-x-8">
            <div className="flex items-center gap-2 md:pt-1">
              <span aria-hidden className="led led-signal shrink-0" />
              <span id="featured-title" className="mono min-w-0 [overflow-wrap:anywhere] text-[0.625rem] leading-snug tracking-[0.14em] text-signal uppercase">
                {h.featuredLabel}
              </span>
            </div>
            <div className="min-w-0">
              <h2 className="display text-[1.5rem] leading-tight md:text-[2rem]">
                <Link href={`/posts/${featured.slug}`} className="transition-colors hover:text-accent-ink">
                  {featured.title}
                </Link>
              </h2>
              {featured.excerpt && <p className="mt-2.5 max-w-[64ch] leading-relaxed text-muted">{featured.excerpt}</p>}
              <p className="mono mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.625rem] tracking-[0.08em] text-faint uppercase">
                <NoMark prefix="NO." value={posts.findIndex((p) => p.slug === featured.slug) + 1} className="text-muted" />
                <span aria-hidden>·</span>
                <span className="tabular-nums">
                  {featured.date.slice(0, 4)}.{dateParts(featured.date).month}.{dateParts(featured.date).day}
                </span>
                <span aria-hidden>·</span>
                <span className="tabular-nums">{featured.readingTime} MIN READ</span>
              </p>
            </div>
          </div>
        </section>
      )}

      {/* 项目入口：一行参数表，不做卡片 */}
      {projectTeaser.length > 0 && (
        <section aria-labelledby="projects-teaser" className="wrap view-reveal border-b border-line py-4 lg:py-5">
          <div className="grid gap-x-8 gap-y-2.5 md:grid-cols-[9rem_minmax(0,1fr)_auto] md:items-baseline">
            <h2 id="projects-teaser" className="mono text-[0.625rem] tracking-[0.14em] uppercase">
              <Link href="/projects" className="text-muted transition-colors hover:text-accent-ink">
                {h.projectsLabel}
              </Link>
            </h2>

            <ul className="flex min-w-0 flex-wrap items-baseline gap-x-5 gap-y-1.5">
              {projectTeaser.map((p) => (
                <li key={`${p.title}-${p.year}`} className="flex min-w-0 items-baseline gap-1.5">
                  <span className="display min-w-0 truncate text-[0.9375rem] leading-none text-ink">{p.title}</span>
                  <span className="mono shrink-0 text-[0.625rem] tracking-[0.06em] text-faint tabular-nums">
                    {p.year}
                  </span>
                </li>
              ))}
            </ul>

            <Link
              href="/projects"
              className="mono min-w-0 max-w-full [overflow-wrap:anywhere] justify-self-start text-[0.6875rem] tracking-[0.08em] text-muted uppercase underline decoration-line-strong underline-offset-4 transition-colors hover:text-accent-ink hover:decoration-accent md:justify-self-end"
            >
              {h.projectsAllLabel} <span aria-hidden>→</span>
            </Link>
          </div>
        </section>
      )}

      {/* 目录 */}
      <section aria-labelledby="index-title" className="wrap py-10 lg:py-12">
        <div className="view-reveal mb-6 flex flex-wrap items-end justify-between gap-6">
          <h2 id="index-title" className="mono text-[0.6875rem] tracking-[0.14em] text-muted uppercase">
            {h.indexLabel}
          </h2>
          <span className="mono min-w-0 max-w-full [overflow-wrap:anywhere] hidden text-[0.625rem] tracking-[0.08em] text-faint uppercase sm:block">
            {h.columnLegend}
          </span>
        </div>

        {posts.length === 0 ? (
          <div className="border-t border-line-ink py-14">
            <div className="flex items-center gap-2.5">
              <span aria-hidden className="led led-amber led-standby shrink-0" />
              <p className="display text-[1.5rem] text-ink">{h.emptyTitle}</p>
            </div>
            <p className="mt-2 max-w-[52ch] text-muted">
              {h.emptyBody}
            </p>
          </div>
        ) : (
          <HomePostIndex />
        )}
      </section>
    </div>
    </HomeDeckProvider>
  );
}
