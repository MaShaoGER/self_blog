"use client";

import { useEffect, useState, type RefObject } from "react";

/**
 * 组合视口可见性与页面前后台状态：仅当元素在视口内且标签页可见时返回 true，
 * 用于 L3 常态动效在离屏或切后台时自动暂停。
 */
export function useActiveInView(ref: RefObject<Element | null>, rootMargin = "40px"): boolean {
  const [inView, setInView] = useState(true);
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const syncVisibility = () => setVisible(document.visibilityState === "visible");
    syncVisibility();
    document.addEventListener("visibilitychange", syncVisibility);

    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      return () => document.removeEventListener("visibilitychange", syncVisibility);
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) setInView(entry.isIntersecting);
      },
      { rootMargin },
    );
    observer.observe(el);

    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", syncVisibility);
    };
  }, [ref, rootMargin]);

  return inView && visible;
}
