import "./register-source.mjs";
import assert from "node:assert/strict";
import { test } from "node:test";
import { MarkdownManager } from "@tiptap/markdown";

const { createMarkdownExtensions } = await import("../components/admin/editor/extensions/markdown-extensions.ts");

function roundtrip(md) {
  const manager = new MarkdownManager({
    extensions: createMarkdownExtensions(),
    markedOptions: { gfm: true, breaks: false },
  });
  const doc = manager.parse(md);
  const out = manager.serialize(doc);
  return { doc, out };
}

test("callout blocks roundtrip across all four kinds and multi-paragraph bodies", () => {
  const md = [
    "> [!NOTE]",
    "> 第一段说明包含 **加粗** 与 `code`。",
    ">",
    "> 第二段补充细节。",
    "",
    "> [!TIP]",
    "> 技巧提示。",
    "",
    "> [!IMPORTANT]",
    "> 关键前提条件。",
    "",
    "> [!WARNING]",
    "> 风险警告操作。",
  ].join("\n");

  const { doc, out } = roundtrip(md);
  const callouts = (doc.content ?? []).filter((n) => n.type === "callout");
  assert.equal(callouts.length, 4);
  assert.deepEqual(
    callouts.map((n) => n.attrs?.kind),
    ["note", "tip", "important", "warning"],
  );
  assert.match(out, /> \[!NOTE\]/);
  assert.match(out, /> \[!TIP\]/);
  assert.match(out, /> \[!IMPORTANT\]/);
  assert.match(out, /> \[!WARNING\]/);
  assert.match(out, /\*\*加粗\*\*/);
  assert.match(out, /第二段补充细节/);
});

test("resource video embed blocks survive roundtrip without turning into generic code blocks", () => {
  const id = "123e4567-e89b-12d3-a456-426614174000";
  const md = [
    "前言段落。",
    "",
    "```resource",
    id,
    "```",
    "",
    "```typescript",
    "const x = 1;",
    "```",
  ].join("\n");

  const { doc, out } = roundtrip(md);
  const types = (doc.content ?? []).map((n) => n.type);
  assert.ok(types.includes("resourceEmbed"));
  assert.ok(types.includes("codeBlock"));
  assert.match(out, new RegExp("```resource\\n" + id + "\\n```"));
  assert.match(out, /```typescript\nconst x = 1;\n```/);
});

test("tables, task lists, images, headings, and inline marks roundtrip cleanly", () => {
  const md = [
    "## 章节标题",
    "",
    "普通段落包含 *斜体*、~~删除线~~ 和 [链接](https://example.com)。",
    "",
    "- [ ] 未完成任务",
    "- [x] 已完成任务",
    "",
    "| 项目 | 状态 |",
    "| --- | --- |",
    "| 编辑器 | 完成 |",
    "",
    "![设备样图](/uploads/2026/01/sample.webp)",
  ].join("\n");

  const { doc, out } = roundtrip(md);
  const types = new Set((doc.content ?? []).map((n) => n.type));
  assert.ok(types.has("heading"));
  assert.ok(types.has("taskList"));
  assert.ok(types.has("table"));
  assert.ok(types.has("image"));
  assert.match(out, /^## 章节标题/m);
  assert.match(out, /- \[ \] 未完成任务/);
  assert.match(out, /- \[x\] 已完成任务/);
  assert.match(out, /\|\s*项目\s*\|\s*状态\s*\|/);
  assert.match(out, /\|\s*编辑器\s*\|\s*完成\s*\|/);
  assert.match(out, /!\[设备样图\]\(\/uploads\/2026\/01\/sample\.webp\)/);
});
