"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { EditorContent, useEditor, type Editor as TiptapEditor } from "@tiptap/react";
import {
  ArrowLeft,
  Code2,
  Eye,
  ImagePlus,
  ListTree,
  RotateCcw,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { savePostAction } from "@/app/admin/posts/actions";
import { cn } from "@/lib/cn";
import { formatDateTime, readingStats, slugify } from "@/lib/format";
import type { PostInput, PostStatus } from "@/lib/types";
import { BubbleToolbar } from "./bubble-toolbar";
import { EditorToolbar } from "./editor-toolbar";
import { createEditorExtensions } from "./extensions/editor-extensions";
import { fromLocalInput, toLocalInput } from "./markdown-ops";
import { MediaPickerDialog, type PickedImage } from "./media-picker-dialog";
import { OutlineSidebar, extractEditorOutline, type OutlineItem } from "./outline-sidebar";
import { SlashMenu } from "./slash-menu";
import { imageFiles, uploadImage } from "./upload";
import { VideoDialog } from "./video-dialog";

type SaveState =
  | { kind: "idle" }
  | { kind: "dirty" }
  | { kind: "saving" }
  | { kind: "saved"; at: string }
  | { kind: "error"; message: string };

type EditMode = "wysiwyg" | "source";

type LocalBackup = {
  title: string;
  content: string;
  updatedAt: string;
};

const AUTOSAVE_MS = 4000;
const LOCAL_BACKUP_MS = 1500;
const STATUS_LABEL: Record<PostStatus, string> = { draft: "草稿", published: "已发布", scheduled: "定时发布" };

function draftKey(slug: string | null) {
  return `self_blog:draft:${slug ?? "new"}`;
}

function readLocalBackup(key: string): LocalBackup | null {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LocalBackup>;
    if (typeof parsed.title === "string" && typeof parsed.content === "string" && typeof parsed.updatedAt === "string") {
      return { title: parsed.title, content: parsed.content, updatedAt: parsed.updatedAt };
    }
    return null;
  } catch {
    return null;
  }
}

export function Editor({ initial, originalSlug: initialOriginal }: { initial: PostInput; originalSlug: string | null }) {
  const router = useRouter();
  const [post, setPost] = useState<PostInput>(initial);
  const [originalSlug, setOriginalSlug] = useState(initialOriginal);
  // 新文章在作者手动修改前，slug 随标题自动生成
  const [slugTouched, setSlugTouched] = useState(initialOriginal !== null);
  const [save, setSave] = useState<SaveState>({ kind: "idle" });
  const [mode, setMode] = useState<EditMode>("wysiwyg");
  const [outlineOpen, setOutlineOpen] = useState(false);
  const [outline, setOutline] = useState<OutlineItem[]>([]);
  const [panelOpen, setPanelOpen] = useState(false);
  const [uploads, setUploads] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [videoOpen, setVideoOpen] = useState(false);
  const [mediaDialogMode, setMediaDialogMode] = useState<"insert" | "cover" | null>(null);
  const [pendingBackup, setPendingBackup] = useState<LocalBackup | null>(null);
  const [localSavedAt, setLocalSavedAt] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const savedSnapshot = useRef(JSON.stringify(initial));
  const savingRef = useRef(false);
  const suppressEditorUpdateRef = useRef(false);
  const syncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const editorRef = useRef<TiptapEditor | null>(null);
  const postRef = useRef(post);
  postRef.current = post;
  const modeRef = useRef(mode);
  modeRef.current = mode;

  const dirty = JSON.stringify(post) !== savedSnapshot.current;
  const isLiveEdit = originalSlug !== null && initial.status !== "draft";
  const stats = useMemo(() => readingStats(post.content), [post.content]);
  const paragraphCount = useMemo(
    () => post.content.split(/\n{2,}/).filter((b) => b.trim().length > 0).length,
    [post.content],
  );

  const update = useCallback((patch: Partial<PostInput>) => {
    setPost((p) => ({ ...p, ...patch }));
  }, []);

  useEffect(() => {
    if (dirty && save.kind !== "saving") setSave({ kind: "dirty" });
  }, [dirty]); // eslint-disable-line react-hooks/exhaustive-deps

  const extensions = useMemo(() => createEditorExtensions(), []);

  const uploadAndInsertImages = useCallback(
    async (files: File[], targetPos?: number) => {
      const ed = editorRef.current;
      if (!files.length) return;
      setUploads((n) => n + files.length);
      const inserted: PickedImage[] = [];
      for (const file of files) {
        try {
          const item = await uploadImage(file);
          const alt = file.name.replace(/\.[^.]+$/, "").replace(/[\[\]]/g, "");
          inserted.push({ url: item.url, alt });
        } catch (err) {
          setNotice(`「${file.name}」${err instanceof Error ? err.message : "上传失败"}`);
        } finally {
          setUploads((n) => n - 1);
        }
      }
      if (!inserted.length) return;
      if (modeRef.current === "wysiwyg" && ed) {
        const nodes = inserted.map((img) => ({
          type: "image",
          attrs: { src: img.url, alt: img.alt },
        }));
        const chain = ed.chain().focus();
        if (targetPos !== undefined) {
          chain.insertContentAt(targetPos, nodes).run();
        } else {
          chain.insertContent(nodes).run();
        }
      } else {
        const block = inserted.map((img) => `![${img.alt}](${img.url})`).join("\n\n");
        update({ content: postRef.current.content ? `${postRef.current.content}\n\n${block}` : block });
      }
    },
    [update],
  );

  const flushMarkdownSync = useCallback((ed?: TiptapEditor | null) => {
    if (!syncTimerRef.current) return postRef.current.content;
    clearTimeout(syncTimerRef.current);
    syncTimerRef.current = null;

    const target = ed ?? editorRef.current;
    if (!target) return postRef.current.content;
    const md = target.getMarkdown();
    postRef.current = { ...postRef.current, content: md };
    setPost((p) => (p.content === md ? p : { ...p, content: md }));
    setOutline(extractEditorOutline(target));
    return md;
  }, []);

  useEffect(() => {
    return () => {
      if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
    };
  }, []);

  const editor = useEditor({
    extensions,
    content: initial.content,
    contentType: "markdown",
    immediatelyRender: false,
    shouldRerenderOnTransaction: false,
    editorProps: {
      attributes: {
        class: "article editor-canvas",
        "aria-label": "正文编辑区",
      },
      handlePaste: (_view, event) => {
        const files = imageFiles(event.clipboardData?.files);
        if (!files.length) return false;
        event.preventDefault();
        void uploadAndInsertImages(files);
        return true;
      },
      handleDrop: (view, event, _slice, moved) => {
        if (moved) return false;
        const files = imageFiles(event.dataTransfer?.files);
        if (!files.length) return false;
        event.preventDefault();
        setDragging(false);
        const coords = view.posAtCoords({ left: event.clientX, top: event.clientY });
        void uploadAndInsertImages(files, coords?.pos);
        return true;
      },
    },
    onCreate: ({ editor: ed }) => {
      editorRef.current = ed;
      setOutline(extractEditorOutline(ed));
    },
    onBlur: ({ editor: ed }) => {
      if (modeRef.current === "wysiwyg" && syncTimerRef.current) {
        flushMarkdownSync(ed);
      }
    },
    onUpdate: ({ editor: ed, transaction }) => {
      if (suppressEditorUpdateRef.current || !transaction.docChanged) return;
      if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
      syncTimerRef.current = setTimeout(() => {
        flushMarkdownSync(ed);
      }, 260);
    },
  });

  useEffect(() => {
    editorRef.current = editor;
  }, [editor]);

  // 检测本地未同步草稿备份
  useEffect(() => {
    const key = draftKey(initialOriginal);
    const backup = readLocalBackup(key);
    if (backup && (backup.title !== initial.title || backup.content !== initial.content)) {
      setPendingBackup(backup);
    }
  }, [initialOriginal, initial.title, initial.content]);

  // 本地 localStorage 防丢备份
  useEffect(() => {
    if (!dirty) return;
    if (!post.title.trim() && !post.content.trim()) return;
    const key = draftKey(originalSlug);
    const t = setTimeout(() => {
      const now = new Date().toISOString();
      try {
        window.localStorage.setItem(
          key,
          JSON.stringify({ title: post.title, content: post.content, updatedAt: now } satisfies LocalBackup),
        );
        setLocalSavedAt(now);
      } catch {
        // 忽略隐私模式下 localStorage 限额异常
      }
    }, LOCAL_BACKUP_MS);
    return () => clearTimeout(t);
  }, [post.title, post.content, dirty, originalSlug]);

  const persist = useCallback(
    async (overrides?: Partial<PostInput>): Promise<boolean> => {
      if (savingRef.current) return false;
      const currentContent =
        modeRef.current === "wysiwyg" && editorRef.current ? flushMarkdownSync(editorRef.current) : postRef.current.content;
      const current = { ...postRef.current, content: currentContent, ...overrides };
      if (!current.title.trim()) {
        setSave({ kind: "error", message: "先写个标题再保存" });
        return false;
      }
      const slug = current.slug || slugify(current.title);
      const payload = { ...current, slug };
      savingRef.current = true;
      setSave({ kind: "saving" });
      const res = await savePostAction(payload, originalSlug);
      savingRef.current = false;
      if (!res.ok) {
        setSave({ kind: "error", message: res.error });
        return false;
      }
      savedSnapshot.current = JSON.stringify({ ...payload, slug: res.slug });
      setPost((p) => ({ ...p, content: currentContent, ...overrides, slug: res.slug }));
      setSave({ kind: "saved", at: res.savedAt });
      setPendingBackup(null);
      try {
        window.localStorage.removeItem(draftKey(initialOriginal));
        window.localStorage.removeItem(draftKey(originalSlug));
        window.localStorage.removeItem(draftKey(res.slug));
      } catch {
        // ignore
      }
      if (originalSlug !== res.slug) {
        setOriginalSlug(res.slug);
        setSlugTouched(true);
        startTransition(() => router.replace(`/admin/posts/${res.slug}/edit`, { scroll: false }));
      }
      return true;
    },
    [flushMarkdownSync, initialOriginal, originalSlug, router],
  );

  // 仅自动保存草稿；已发布或定时文章需手动点击「更新」
  useEffect(() => {
    if (!dirty || isLiveEdit || post.status !== "draft" || !post.title.trim()) return;
    const t = setTimeout(() => void persist(), AUTOSAVE_MS);
    return () => clearTimeout(t);
  }, [post, dirty, isLiveEdit, persist]);

  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        void persist();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [persist]);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 5000);
    return () => clearTimeout(t);
  }, [notice]);

  function switchMode(next: EditMode) {
    if (next === mode) return;
    if (next === "source") {
      flushMarkdownSync(editor);
      setMode("source");
      return;
    }
    if (editor) {
      suppressEditorUpdateRef.current = true;
      try {
        editor.commands.setContent(postRef.current.content, { contentType: "markdown" });
        setOutline(extractEditorOutline(editor));
      } finally {
        suppressEditorUpdateRef.current = false;
      }
    }
    setMode("wysiwyg");
  }

  function restoreLocalBackup() {
    if (!pendingBackup) return;
    const { title, content } = pendingBackup;
    update({ title, content });
    if (editor && mode === "wysiwyg") {
      suppressEditorUpdateRef.current = true;
      try {
        editor.commands.setContent(content, { contentType: "markdown" });
        setOutline(extractEditorOutline(editor));
      } finally {
        suppressEditorUpdateRef.current = false;
      }
    }
    setPendingBackup(null);
    setNotice("已恢复本地备份内容");
  }

  function dismissLocalBackup() {
    setPendingBackup(null);
    try {
      window.localStorage.removeItem(draftKey(initialOriginal));
    } catch {
      // ignore
    }
  }

  function handlePickedImages(images: PickedImage[]) {
    if (!images.length) return;
    if (mediaDialogMode === "cover") {
      update({ cover: images[0].url });
      return;
    }
    if (mode === "wysiwyg" && editor) {
      editor
        .chain()
        .focus()
        .insertContent(images.map((img) => ({ type: "image", attrs: { src: img.url, alt: img.alt } })))
        .run();
    } else {
      const block = images.map((img) => `![${img.alt}](${img.url})`).join("\n\n");
      update({ content: postRef.current.content ? `${postRef.current.content}\n\n${block}` : block });
    }
  }

  function insertVideoResource(id: string) {
    if (mode === "wysiwyg" && editor) {
      editor.chain().focus().insertResourceEmbed(id).run();
    } else {
      const block = "```resource\n" + id + "\n```";
      update({ content: postRef.current.content ? `${postRef.current.content}\n\n${block}` : block });
    }
    setNotice("视频已插入正文；该附件默认不列入公开资源目录");
  }

  function jumpToOutline(pos: number) {
    if (!editor) return;
    if (mode === "source") switchMode("wysiwyg");
    requestAnimationFrame(() => {
      editor.chain().focus().setTextSelection(pos + 1).run();
      try {
        const domInfo = editor.view.domAtPos(pos + 1);
        const nodeEl = domInfo.node instanceof HTMLElement ? domInfo.node : domInfo.node.parentElement;
        nodeEl?.scrollIntoView({ behavior: "smooth", block: "center" });
      } catch {
        // ignore
      }
    });
    if (typeof window !== "undefined" && window.innerWidth < 1280) {
      setOutlineOpen(false);
    }
  }

  async function publish() {
    const scheduled = new Date(post.date).getTime() > Date.now() + 60_000;
    const status: PostStatus = scheduled ? "scheduled" : "published";
    if (await persist({ status })) {
      setNotice(scheduled ? `已设为定时发布，将于 ${formatDateTime(post.date)} 上线` : "已发布");
    }
  }

  async function unpublish() {
    if (await persist({ status: "draft" })) setNotice("已撤回为草稿，访客将看不到这篇文章");
  }

  const primaryLabel =
    post.status === "draft"
      ? new Date(post.date).getTime() > Date.now() + 60_000
        ? "定时发布"
        : "发布"
      : "更新";

  const ledClass =
    uploads > 0 || save.kind === "saving"
      ? "led-amber led-live"
      : save.kind === "error"
        ? "led-signal"
        : dirty
          ? "led-amber"
          : "led-green";

  return (
    <div className="flex min-h-dvh flex-col bg-bg">
      {/* 顶栏 */}
      <header className="sticky top-0 z-20 flex h-14 items-center gap-2 border-b border-line bg-bg/95 px-3 backdrop-blur sm:px-5">
        <a
          href="/admin/posts"
          onClick={(e) => {
            if (dirty && !confirm("还有未保存的修改，确定离开吗？")) e.preventDefault();
          }}
          className="inline-flex size-9 items-center justify-center text-muted transition-colors hover:bg-surface-2 hover:text-ink"
          aria-label="返回文章列表"
        >
          <ArrowLeft className="size-[1.1rem]" strokeWidth={1.7} />
        </a>

        <div className="flex min-w-0 items-center gap-2">
          <span aria-hidden className={cn("led shrink-0", ledClass)} />
          <span
            className={cn(
              "mono shrink-0 border px-1.5 py-0.5 text-[0.625rem] tracking-[0.12em] whitespace-nowrap uppercase",
              post.status === "draft" ? "border-line-strong text-muted" : "border-accent/50 text-accent-ink",
            )}
          >
            {STATUS_LABEL[post.status]}
          </span>
          <SaveIndicator state={save} uploads={uploads} live={isLiveEdit} />
        </div>

        <div className="ml-auto flex items-center gap-1.5">
          {/* 模式切换：所见即所得 / 源码 */}
          <div role="tablist" aria-label="编辑模式" className="flex border border-line bg-surface p-0.5">
            <button
              type="button"
              role="tab"
              aria-selected={mode === "wysiwyg"}
              onClick={() => switchMode("wysiwyg")}
              className={cn(
                "inline-flex h-7 items-center gap-1 px-2 text-xs whitespace-nowrap transition-colors",
                mode === "wysiwyg" ? "bg-ink text-bg" : "text-muted hover:text-ink",
              )}
              title="所见即所得"
            >
              <Eye className="size-3.5" strokeWidth={1.7} />
              <span className="max-sm:hidden">所见即所得</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "source"}
              onClick={() => switchMode("source")}
              className={cn(
                "inline-flex h-7 items-center gap-1 px-2 text-xs whitespace-nowrap transition-colors",
                mode === "source" ? "bg-ink text-bg" : "text-muted hover:text-ink",
              )}
              title="查看或编辑 Markdown 源码"
            >
              <Code2 className="size-3.5" strokeWidth={1.7} />
              <span className="max-sm:hidden">源码</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setOutlineOpen((v) => !v)}
            aria-expanded={outlineOpen}
            aria-controls="post-outline"
            className={cn(
              "inline-flex size-9 items-center justify-center transition-colors hover:bg-surface-2 hover:text-ink",
              outlineOpen ? "bg-surface-2 text-ink" : "text-muted",
            )}
            aria-label="文章大纲"
            title="文章大纲"
          >
            <ListTree className="size-[1.05rem]" strokeWidth={1.7} />
          </button>

          <button
            type="button"
            onClick={() => setPanelOpen((v) => !v)}
            aria-expanded={panelOpen}
            aria-controls="post-settings"
            className={cn(
              "inline-flex size-9 items-center justify-center transition-colors hover:bg-surface-2 hover:text-ink",
              panelOpen ? "bg-surface-2 text-ink" : "text-muted",
            )}
            aria-label="文章设置"
            title="文章设置"
          >
            <SlidersHorizontal className="size-[1.05rem]" strokeWidth={1.7} />
          </button>

          {post.status === "draft" && (
            <button
              type="button"
              onClick={() => void persist()}
              disabled={save.kind === "saving" || !dirty}
              className="btn btn-ghost hidden h-9 px-3 text-sm disabled:opacity-50 sm:inline-flex"
            >
              保存草稿
            </button>
          )}
          <button
            type="button"
            onClick={() => void (post.status === "draft" ? publish() : persist())}
            disabled={save.kind === "saving" || uploads > 0 || (post.status !== "draft" && !dirty)}
            className="btn btn-primary h-9 shrink-0 whitespace-nowrap px-3.5 text-sm disabled:opacity-50 sm:px-4"
          >
            {primaryLabel}
          </button>
        </div>
      </header>

      {/* 工具栏 */}
      <EditorToolbar
        editor={editor}
        disabled={mode === "source"}
        uploads={uploads}
        onOpenMedia={() => setMediaDialogMode("insert")}
        onOpenVideo={() => setVideoOpen(true)}
      />

      {/* 三区主体 */}
      <div className="relative flex flex-1">
        <OutlineSidebar
          open={outlineOpen}
          items={outline}
          onSelect={jumpToOutline}
          onClose={() => setOutlineOpen(false)}
        />

        {/* 写作画布 */}
        <main
          className="relative flex min-w-0 flex-1 flex-col"
          onDragOver={(e) => {
            if (e.dataTransfer.types.includes("Files")) {
              e.preventDefault();
              setDragging(true);
            }
          }}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragging(false);
          }}
          onDrop={(e) => {
            if (!e.dataTransfer.files.length) return;
            const files = imageFiles(e.dataTransfer.files);
            if (!files.length) return;
            e.preventDefault();
            setDragging(false);
            if (mode === "source") void uploadAndInsertImages(files);
          }}
        >
          <div className="mx-auto w-full max-w-[46rem] flex-1 px-5 pb-28 pt-7 sm:px-10 sm:pt-10">
            {pendingBackup && (
              <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border border-accent/50 bg-accent-soft/60 px-4 py-2.5 text-xs">
                <span className="flex items-center gap-2 text-ink">
                  <RotateCcw className="size-3.5 text-accent" />
                  检测到本地草稿备份（{formatDateTime(pendingBackup.updatedAt).slice(-5)}），与当前版本不同。
                </span>
                <div className="flex items-center gap-2">
                  <button type="button" onClick={restoreLocalBackup} className="btn btn-primary h-7 px-2.5 text-xs">
                    恢复备份
                  </button>
                  <button type="button" onClick={dismissLocalBackup} className="btn btn-ghost h-7 px-2 text-xs">
                    忽略
                  </button>
                </div>
              </div>
            )}

            {/* 封面快捷区 */}
            {post.cover ? (
              <div className="group relative mb-7 border border-line-ink bg-surface">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={post.cover} alt="文章封面" className="aspect-[16/9] max-h-72 w-full object-cover" />
                <div className="absolute right-2.5 bottom-2.5 flex gap-1.5 opacity-95 transition-opacity sm:opacity-0 sm:group-hover:opacity-100">
                  <button
                    type="button"
                    onClick={() => setMediaDialogMode("cover")}
                    className="border border-line-ink bg-bg/95 px-2.5 py-1 text-xs text-ink hover:bg-ink hover:text-bg"
                  >
                    更换封面
                  </button>
                  <button
                    type="button"
                    onClick={() => update({ cover: "" })}
                    className="border border-line-ink bg-bg/95 px-2.5 py-1 text-xs text-accent-ink hover:bg-accent hover:text-white"
                  >
                    移除
                  </button>
                </div>
              </div>
            ) : (
              <div className="mb-4">
                <button
                  type="button"
                  onClick={() => setMediaDialogMode("cover")}
                  className="mono inline-flex items-center gap-1.5 border border-dashed border-line-strong px-2.5 py-1 text-[0.6875rem] tracking-[0.08em] text-muted uppercase transition-colors hover:border-accent hover:text-ink"
                >
                  <ImagePlus className="size-3.5" strokeWidth={1.7} />
                  <span>+ 添加封面</span>
                </button>
              </div>
            )}

            {/* 文章标题 */}
            <label htmlFor="post-title" className="sr-only">
              标题
            </label>
            <textarea
              id="post-title"
              rows={1}
              value={post.title}
              placeholder="输入文章标题…"
              onChange={(e) => {
                const title = e.target.value.replace(/\n/g, "");
                update(slugTouched ? { title } : { title, slug: title.trim() ? slugify(title) : "" });
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  if (mode === "wysiwyg") editor?.commands.focus("start");
                }
              }}
              className="field-sizing-content w-full resize-none bg-transparent font-[family-name:var(--font-display)] text-[1.875rem] font-extrabold leading-[1.15] tracking-[-0.025em] text-ink outline-none placeholder:text-faint sm:text-[2.375rem]"
            />

            {/* 轻量参数摘要行 */}
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 border-b border-line-ink pb-4 text-xs text-muted">
              <button
                type="button"
                onClick={() => setPanelOpen(true)}
                className="mono hover:text-accent-ink"
                title="点击编辑链接与文章设置"
              >
                /posts/{post.slug || "untitled"}
              </button>
              {post.series && <span className="mono text-ink-soft">SERIES · {post.series}</span>}
              {post.tags.length > 0 && (
                <span className="flex flex-wrap gap-1">
                  {post.tags.map((t) => (
                    <span key={t} className="mono border border-line bg-surface px-1.5 py-0.5 text-[0.625rem] text-ink-soft">
                      #{t}
                    </span>
                  ))}
                </span>
              )}
              <button
                type="button"
                onClick={() => setPanelOpen(true)}
                className="ml-auto text-xs text-muted underline decoration-line-strong underline-offset-4 hover:text-ink"
              >
                属性设置
              </button>
            </div>

            {/* 正文画布：WYSIWYG 或 源码 */}
            <div
              className="mt-7 min-h-[55vh] cursor-text"
              onClick={(e) => {
                if (mode === "wysiwyg" && e.target === e.currentTarget) {
                  editor?.commands.focus("end");
                }
              }}
            >
              {mode === "wysiwyg" ? (
                <>
                  <EditorContent editor={editor} />
                  <BubbleToolbar editor={editor} />
                  <SlashMenu
                    editor={editor}
                    actions={{
                      openMedia: () => setMediaDialogMode("insert"),
                      openVideo: () => setVideoOpen(true),
                    }}
                  />
                </>
              ) : (
                <div>
                  <label htmlFor="post-source" className="sr-only">
                    Markdown 源码
                  </label>
                  <textarea
                    id="post-source"
                    value={post.content}
                    onChange={(e) => update({ content: e.target.value })}
                    onPaste={(e) => {
                      const files = imageFiles(e.clipboardData.files);
                      if (files.length) {
                        e.preventDefault();
                        void uploadAndInsertImages(files);
                      }
                    }}
                    placeholder={"直接编辑 Markdown 源码…"}
                    spellCheck={false}
                    className="field-sizing-content min-h-[58vh] w-full resize-none border border-line bg-surface/40 p-4 font-mono text-[0.875rem] leading-[1.85] text-ink-soft outline-none focus:border-accent placeholder:text-faint"
                  />
                </div>
              )}
            </div>
          </div>

          {dragging && (
            <div className="pointer-events-none fixed inset-4 z-30 grid place-items-center border-2 border-dashed border-accent bg-accent-soft/65 text-sm font-medium text-accent-ink">
              松开鼠标即可上传并插入图片
            </div>
          )}

          {/* 底部工业状态栏 */}
          <footer className="sticky bottom-0 z-10 border-t border-line bg-bg/95 px-4 py-1.5 backdrop-blur sm:px-6">
            <div className="mx-auto flex max-w-[54rem] items-center justify-between gap-3 text-[0.6875rem] text-muted">
              <div className="mono flex items-center gap-3 uppercase">
                <span className="inline-flex items-center gap-1.5 text-ink-soft">
                  <span aria-hidden className={cn("led scale-75", ledClass)} />
                  {mode === "wysiwyg" ? "WYSIWYG" : "MARKDOWN"}
                </span>
                {localSavedAt && !dirty && (
                  <span className="max-sm:hidden">备份已同步</span>
                )}
                {localSavedAt && dirty && (
                  <span className="max-sm:hidden">本地已备份 {formatDateTime(localSavedAt).slice(-5)}</span>
                )}
              </div>

              <div className="mono flex items-center gap-3 tabular-nums">
                <span>{paragraphCount} 段</span>
                <span>{stats.wordCount} 字</span>
                <span>约 {stats.readingTime} 分钟</span>
                <span className="hidden text-faint md:inline">输入 / 插入块 · ⌘S 保存</span>
              </div>
            </div>
          </footer>
        </main>

        {/* 右侧文章设置抽屉 */}
        {panelOpen && (
          <div className="fixed inset-0 z-30 bg-ink/20 lg:hidden" onClick={() => setPanelOpen(false)} aria-hidden />
        )}
        <aside
          id="post-settings"
          aria-label="文章设置"
          hidden={!panelOpen}
          className="fixed inset-x-0 bottom-0 z-40 max-h-[85dvh] overflow-y-auto border-t border-line-strong bg-surface pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-[var(--shadow)] lg:sticky lg:top-14 lg:inset-auto lg:z-0 lg:h-[calc(100dvh-3.5rem)] lg:max-h-none lg:w-[20rem] lg:shrink-0 lg:rounded-none lg:border-l lg:border-t-0 lg:shadow-none"
        >
          <div className="flex items-center justify-between px-5 pb-2 pt-4">
            <h2 className="text-[0.9375rem] font-[620]">文章设置</h2>
            <button
              type="button"
              onClick={() => setPanelOpen(false)}
              className="inline-flex size-10 items-center justify-center text-muted transition-colors hover:bg-surface-2 hover:text-ink"
              aria-label="关闭文章设置"
            >
              <X className="size-[1.05rem]" strokeWidth={1.7} />
            </button>
          </div>
          <div className="space-y-6 px-5 pb-4">
            <Field label="链接名" hint={`/posts/${post.slug || "…"}`}>
              <input
                className="field h-10 font-mono text-sm"
                value={post.slug}
                onChange={(e) => {
                  setSlugTouched(true);
                  update({ slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-") });
                }}
                spellCheck={false}
                autoCapitalize="off"
              />
            </Field>

            <Field
              label="发布时间"
              hint={post.status === "draft" ? "设成未来的时间，点发布后就会定时上线" : undefined}
            >
              <input
                type="datetime-local"
                className="field h-10 text-sm"
                value={toLocalInput(post.date)}
                onChange={(e) => update({ date: fromLocalInput(e.target.value) })}
              />
            </Field>

            <Field label="标签" hint="用逗号或空格分隔">
              <TagInput tags={post.tags} onChange={(tags) => update({ tags })} />
            </Field>

            <Field label="系列" hint="留空表示不属于系列；同一系列的文章会按时间自动编号">
              <input
                className="field h-10 text-sm"
                value={post.series ?? ""}
                onChange={(e) => update({ series: e.target.value })}
                placeholder="比如 版式实验"
              />
            </Field>

            <Field label="摘要" hint="留空会自动截取正文开头">
              <textarea
                className="field min-h-24 resize-y py-2.5 text-sm leading-relaxed"
                value={post.excerpt ?? ""}
                maxLength={280}
                onChange={(e) => update({ excerpt: e.target.value })}
              />
            </Field>

            <div>
              <span className="text-sm font-[550] text-ink-soft">封面</span>
              {post.cover ? (
                <div className="mt-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={post.cover} alt="当前封面" className="aspect-[16/9] w-full border border-line-strong object-cover" />
                  <div className="mt-2 flex gap-2">
                    <button
                      type="button"
                      className="btn btn-ghost h-9 flex-1 text-sm"
                      onClick={() => setMediaDialogMode("cover")}
                    >
                      更换 / 选图库
                    </button>
                    <button type="button" className="btn btn-ghost h-9 flex-1 text-sm" onClick={() => update({ cover: "" })}>
                      移除封面
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setMediaDialogMode("cover")}
                  className="mt-2 flex aspect-[16/9] w-full items-center justify-center gap-2 border border-dashed border-line-strong text-sm text-muted transition-colors hover:border-accent/50 hover:text-ink"
                >
                  <ImagePlus className="size-4" strokeWidth={1.7} />
                  从图库选择或上传封面
                </button>
              )}
            </div>

            <label className="flex min-h-11 cursor-pointer items-center justify-between gap-4">
              <span>
                <span className="block text-sm font-[550] text-ink-soft">精选</span>
                <span className="block text-xs text-muted">放在首页顶部</span>
              </span>
              <input
                type="checkbox"
                checked={post.featured ?? false}
                onChange={(e) => update({ featured: e.target.checked })}
                className="size-5 accent-[var(--accent)]"
              />
            </label>

            {post.status !== "draft" && (
              <div className="border-t border-line pt-5">
                <button type="button" onClick={() => void unpublish()} className="btn btn-ghost h-10 w-full text-sm">
                  撤回为草稿
                </button>
                {originalSlug && post.status === "published" && (
                  <a href={`/posts/${originalSlug}`} target="_blank" className="link-underline mt-3 block text-center text-sm text-muted">
                    在站点中查看
                  </a>
                )}
              </div>
            )}
          </div>
        </aside>
      </div>

      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-12 z-50 flex justify-center px-4">
        {notice && (
          <p className="pointer-events-auto max-w-md border border-line-strong bg-ink px-4 py-2.5 text-sm text-bg shadow-[var(--shadow)]">
            {notice}
          </p>
        )}
      </div>

      {videoOpen && <VideoDialog onClose={() => setVideoOpen(false)} onInsert={insertVideoResource} />}
      {mediaDialogMode && (
        <MediaPickerDialog
          mode={mediaDialogMode}
          onClose={() => setMediaDialogMode(null)}
          onSelect={handlePickedImages}
        />
      )}
    </div>
  );
}

function SaveIndicator({ state, uploads, live }: { state: SaveState; uploads: number; live: boolean }) {
  let text = "";
  let tone = "text-faint";
  if (uploads > 0) text = `正在上传 ${uploads} 张图片…`;
  else if (state.kind === "saving") text = "保存中…";
  else if (state.kind === "saved") text = `已保存 ${formatDateTime(state.at).slice(-5)}`;
  else if (state.kind === "dirty") text = live ? "有未发布的修改" : "未保存";
  else if (state.kind === "error") {
    text = state.message;
    tone = "text-accent-ink";
  }
  return (
    <span role="status" aria-live="polite" className={cn("truncate text-xs max-sm:max-w-[6.5rem]", tone)}>
      {text}
    </span>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="text-sm font-[550] text-ink-soft">{label}</span>
      <div className="mt-2">{children}</div>
      {hint && <span className="mt-1.5 block break-all text-xs text-muted">{hint}</span>}
    </label>
  );
}

function TagInput({ tags, onChange }: { tags: string[]; onChange: (tags: string[]) => void }) {
  const [draft, setDraft] = useState("");
  function commit(raw: string) {
    const added = raw.split(/[,，\s]+/).map((t) => t.trim()).filter(Boolean);
    if (added.length) onChange([...new Set([...tags, ...added])].slice(0, 12));
    setDraft("");
  }
  return (
    <div className="field flex min-h-10 flex-wrap items-center gap-1.5 py-1.5">
      {tags.map((t) => (
        <span key={t} className="inline-flex items-center gap-1 border border-line-strong bg-surface-2 py-0.5 pr-1 pl-2 text-xs text-ink-soft">
          {t}
          <button
            type="button"
            onClick={() => onChange(tags.filter((x) => x !== t))}
            className="inline-flex size-5 items-center justify-center text-muted transition-colors hover:bg-line hover:text-ink"
            aria-label={`移除标签 ${t}`}
          >
            <X className="size-3" strokeWidth={2} />
          </button>
        </span>
      ))}
      <input
        value={draft}
        onChange={(e) => {
          const v = e.target.value;
          if (/[,，\s]$/.test(v)) commit(v);
          else setDraft(v);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            commit(draft);
          } else if (e.key === "Backspace" && !draft && tags.length) {
            onChange(tags.slice(0, -1));
          }
        }}
        onBlur={() => commit(draft)}
        placeholder={tags.length ? "" : "比如 随笔 前端"}
        className="min-w-[5rem] flex-1 bg-transparent text-sm outline-none placeholder:text-faint"
      />
    </div>
  );
}
