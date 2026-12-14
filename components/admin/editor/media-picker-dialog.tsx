"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Image as ImageIcon, ImageUp, LoaderCircle, Search, Upload, X } from "lucide-react";
import { cn } from "@/lib/cn";
import type { UploadItem } from "@/lib/types";
import { fetchUploads, imageFiles, uploadImage } from "./upload";

type Tab = "library" | "upload";

export type PickedImage = {
  url: string;
  alt: string;
};

function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function fileName(path: string) {
  return path.split("/").pop() ?? path;
}

export function MediaPickerDialog({
  mode,
  onClose,
  onSelect,
}: {
  mode: "insert" | "cover";
  onClose: () => void;
  onSelect: (images: PickedImage[]) => void;
}) {
  const uid = useId();
  const titleId = `${uid}-title`;
  const searchId = `${uid}-search`;
  const altId = `${uid}-alt`;

  const dialogRef = useRef<HTMLDialogElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const closedRef = useRef(false);

  const [tab, setTab] = useState<Tab>("library");
  const [items, setItems] = useState<UploadItem[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [listError, setListError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [selectedUrl, setSelectedUrl] = useState<string | null>(null);
  const [alt, setAlt] = useState("");
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    closedRef.current = false;
    const active = document.activeElement;
    openerRef.current = active instanceof HTMLElement ? active : null;
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();

    let cancelled = false;
    void (async () => {
      setLoadingList(true);
      setListError(null);
      try {
        const list = await fetchUploads();
        if (!cancelled) setItems(list);
      } catch (err) {
        if (!cancelled) setListError(err instanceof Error ? err.message : "读取图库失败");
      } finally {
        if (!cancelled) setLoadingList(false);
      }
    })();

    return () => {
      cancelled = true;
      closedRef.current = true;
      if (dialog?.open) dialog.close();
      const opener = openerRef.current;
      if (opener?.isConnected) opener.focus();
    };
  }, []);

  function requestClose() {
    if (closedRef.current) return;
    closedRef.current = true;
    dialogRef.current?.close();
    onClose();
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter((item) => item.path.toLowerCase().includes(q));
  }, [items, query]);

  async function handleFiles(raw: FileList | File[] | null) {
    const files = imageFiles(raw);
    if (!files.length) {
      setUploadError("请选择 JPG、PNG、WebP、GIF 或 AVIF 图片");
      return;
    }
    const targetFiles = mode === "cover" ? files.slice(0, 1) : files;
    setUploading(true);
    setUploadError(null);
    const uploaded: PickedImage[] = [];
    try {
      for (const file of targetFiles) {
        const item = await uploadImage(file);
        const defaultAlt = file.name.replace(/\.[^.]+$/, "").replace(/[\[\]]/g, "");
        uploaded.push({ url: item.url, alt: defaultAlt });
      }
      onSelect(uploaded);
      requestClose();
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "上传失败");
    } finally {
      setUploading(false);
    }
  }

  function confirmFromLibrary() {
    if (!selectedUrl) return;
    onSelect([{ url: selectedUrl, alt: alt.trim() }]);
    requestClose();
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      className="m-auto max-h-[90dvh] w-[calc(100%_-_2rem)] max-w-[44rem] overflow-hidden border border-line-ink bg-bg p-0 text-ink shadow-[var(--shadow)] backdrop:bg-black/40"
      onCancel={(e) => {
        e.preventDefault();
        requestClose();
      }}
      onClick={(e) => {
        if (e.target !== e.currentTarget) return;
        const rect = e.currentTarget.getBoundingClientRect();
        if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) {
          requestClose();
        }
      }}
    >
      <div className="flex max-h-[90dvh] flex-col">
        <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
          <div>
            <h2 id={titleId} className="text-[0.9375rem] font-[650] text-ink">
              {mode === "cover" ? "选择或上传封面" : "插入图片"}
            </h2>
            <p className="mt-0.5 text-xs text-muted">
              {mode === "cover" ? "从图库挑选已有图片，或直接上传新封面。" : "可从图库直接复用已有图片，或上传新图片到正文。"}
            </p>
          </div>
          <button
            type="button"
            onClick={requestClose}
            aria-label="关闭图片选择"
            className="inline-flex size-9 items-center justify-center text-muted transition-colors hover:bg-surface-2 hover:text-ink"
          >
            <X className="size-4" strokeWidth={1.7} />
          </button>
        </div>

        <div role="tablist" aria-label="图片来源" className="flex border-b border-line bg-surface/50 px-5">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "library"}
            onClick={() => setTab("library")}
            className={cn(
              "inline-flex h-10 items-center gap-1.5 border-b-2 px-3 text-sm transition-colors",
              tab === "library" ? "border-accent font-medium text-ink" : "border-transparent text-muted hover:text-ink",
            )}
          >
            <ImageIcon className="size-4" strokeWidth={1.7} />
            从图库选择
            {!loadingList && <span className="mono text-[0.6875rem] text-muted">({items.length})</span>}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "upload"}
            onClick={() => setTab("upload")}
            className={cn(
              "inline-flex h-10 items-center gap-1.5 border-b-2 px-3 text-sm transition-colors",
              tab === "upload" ? "border-accent font-medium text-ink" : "border-transparent text-muted hover:text-ink",
            )}
          >
            <Upload className="size-4" strokeWidth={1.7} />
            上传新图片
          </button>
        </div>

        {tab === "library" ? (
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="border-b border-line px-5 py-3">
              <label htmlFor={searchId} className="sr-only">
                搜索文件名
              </label>
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
                <input
                  id={searchId}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="按路径或文件名筛选…"
                  className="field h-9 pl-9 text-sm"
                />
              </div>
            </div>

            <div className="min-h-[14rem] flex-1 overflow-y-auto px-5 py-4">
              {loadingList ? (
                <div className="flex h-44 items-center justify-center gap-2 text-sm text-muted">
                  <LoaderCircle className="size-4 animate-spin" />
                  <span>正在读取图库…</span>
                </div>
              ) : listError ? (
                <div className="border border-accent/40 bg-accent-soft px-4 py-3 text-sm text-accent-ink">
                  {listError}
                </div>
              ) : filtered.length === 0 ? (
                <div className="py-12 text-center text-sm text-muted">
                  <p>{items.length === 0 ? "图库里还没有图片" : "没有找到匹配的图片"}</p>
                  <button
                    type="button"
                    onClick={() => setTab("upload")}
                    className="btn btn-secondary mt-3 h-9 text-sm"
                  >
                    上传新图片
                  </button>
                </div>
              ) : (
                <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
                  {filtered.map((item) => {
                    const active = selectedUrl === item.url;
                    const name = fileName(item.path);
                    return (
                      <li key={item.path}>
                        <button
                          type="button"
                          onClick={() => setSelectedUrl(item.url)}
                          onDoubleClick={() => {
                            onSelect([{ url: item.url, alt: alt.trim() }]);
                            requestClose();
                          }}
                          className={cn(
                            "group block w-full border text-left transition-colors",
                            active ? "border-accent bg-accent-soft/40 ring-1 ring-accent" : "border-line hover:border-line-strong",
                          )}
                        >
                          <div className="aspect-[4/3] overflow-hidden bg-surface-2">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={item.url} alt={name} loading="lazy" className="size-full object-cover" />
                          </div>
                          <div className="px-2 py-1.5">
                            <p className="truncate font-mono text-[0.6875rem] text-ink-soft" title={item.path}>
                              {name}
                            </p>
                            <p className="mono mt-0.5 text-[0.625rem] text-muted">{formatSize(item.size)}</p>
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            <div className="flex flex-col gap-3 border-t border-line bg-surface/50 px-5 py-3 sm:flex-row sm:items-center sm:justify-between">
              {mode === "insert" ? (
                <div className="flex flex-1 items-center gap-2">
                  <label htmlFor={altId} className="mono shrink-0 text-[0.6875rem] text-muted uppercase">
                    图注
                  </label>
                  <input
                    id={altId}
                    value={alt}
                    onChange={(e) => setAlt(e.target.value)}
                    placeholder="图片说明（可选）"
                    className="field h-9 text-sm"
                  />
                </div>
              ) : (
                <span className="text-xs text-muted">双击图片可直接设作封面</span>
              )}
              <div className="flex justify-end gap-2">
                <button type="button" onClick={requestClose} className="btn btn-ghost h-9 text-sm">
                  取消
                </button>
                <button
                  type="button"
                  disabled={!selectedUrl}
                  onClick={confirmFromLibrary}
                  className="btn btn-primary h-9 px-4 text-sm"
                >
                  {mode === "cover" ? "设为封面" : "插入图片"}
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="p-5">
            <div
              onDragOver={(e) => {
                if (e.dataTransfer.types.includes("Files")) {
                  e.preventDefault();
                  setDragging(true);
                }
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                void handleFiles(e.dataTransfer.files);
              }}
              className={cn(
                "flex min-h-52 flex-col items-center justify-center border border-dashed px-6 py-8 text-center transition-colors",
                dragging ? "border-accent bg-accent-soft/50" : "border-line-strong bg-surface/40",
              )}
            >
              {uploading ? (
                <div className="flex items-center gap-2 text-sm text-ink">
                  <LoaderCircle className="size-4 animate-spin text-accent" />
                  <span>正在压缩并上传图片…</span>
                </div>
              ) : (
                <>
                  <ImageUp className="size-7 text-muted" strokeWidth={1.5} />
                  <p className="mt-3 text-sm font-medium text-ink">把图片拖到这里，或者点击选择文件</p>
                  <p className="mt-1 text-xs text-muted">
                    支持 JPG、PNG、WebP、GIF、AVIF，单张最大 15 MB{mode === "insert" ? "，支持多选" : ""}
                  </p>
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="btn btn-primary mt-4 h-9 px-4 text-sm"
                  >
                    选择图片
                  </button>
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/*"
                    multiple={mode === "insert"}
                    hidden
                    onChange={(e) => {
                      void handleFiles(e.target.files);
                      e.target.value = "";
                    }}
                  />
                </>
              )}
            </div>
            {uploadError && (
              <p role="alert" className="mt-3 border border-accent/40 bg-accent-soft px-3 py-2 text-sm text-accent-ink">
                {uploadError}
              </p>
            )}
          </div>
        )}
      </div>
    </dialog>
  );
}
