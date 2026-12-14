export type CalloutKind = "note" | "tip" | "important" | "warning";

export const CALLOUT_KINDS: readonly CalloutKind[] = ["note", "tip", "important", "warning"];

export const CALLOUT_META: Record<CalloutKind, { tag: string; label: string }> = {
  note: { tag: "NOTE", label: "提示" },
  tip: { tag: "TIP", label: "技巧" },
  important: { tag: "IMPORTANT", label: "注意" },
  warning: { tag: "WARNING", label: "警告" },
};

export function normalizeCalloutKind(raw: string | undefined): CalloutKind {
  const key = raw?.toLowerCase();
  return key === "tip" || key === "important" || key === "warning" ? key : "note";
}
