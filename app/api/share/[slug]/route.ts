import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { formatDateShort } from "@/lib/format";
import { getLivePost } from "@/lib/posts";
import { getSettings } from "@/lib/settings";

const execute = promisify(execFile);
const cards = new Map<string, Promise<Uint8Array<ArrayBuffer>>>();
let pending = 0;
let queue = Promise.resolve();

function enqueue(key: string) {
  pending++;
  const task = queue.then(async () => {
    const { stdout } = await execute(process.execPath, ["scripts/share-card.mjs", key], {
      encoding: "buffer", timeout: 10000, maxBuffer: 4 * 1024 * 1024,
    });
    return new Uint8Array(stdout);
  });
  queue = task.then(() => {}, () => { cards.delete(key); }).finally(() => { pending--; });
  return task;
}

export async function GET(_request: Request, { params }: RouteContext<"/api/share/[slug]">) {
  const { slug } = await params;
  const post = await getLivePost(slug);
  if (!post) return new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });
  const site = await getSettings();
  const key = JSON.stringify({
    title: post.title.slice(0, 128), author: site.author.slice(0, 64), site: site.title.slice(0, 64),
    date: formatDateShort(post.date), minutes: post.readingTime,
  });
  let image = cards.get(key);
  if (!image) {
    // 同一张图只生成一次，限制并行进程和驻留内存。
    if (pending >= 12) return new Response(null, { status: 503, headers: { "Retry-After": "3" } });
    image = enqueue(key);
    if (cards.size >= 32) cards.delete(cards.keys().next().value!);
    cards.set(key, image);
  }
  return new Response(await image, {
    headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=0, s-maxage=600" },
  });
}
