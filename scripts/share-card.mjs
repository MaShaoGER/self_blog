// Keep the renderer in its own process. Uploads disable Sharp's SVG loader globally.
import { readFile } from "node:fs/promises";
import React from "react";
import { ImageResponse } from "next/og.js";

const { title, site, author, date, minutes } = JSON.parse(process.argv[2]);
const [font, glyphs] = await Promise.all([
  readFile("assets/share/share-cn.woff"),
  readFile("assets/share/glyphs.txt", "utf8"),
]);
const supported = new Set(glyphs);
// Avoid fetching fallback fonts or emoji during rendering.
function label(value, max) {
  const chars = Array.from(value.trim().replace(/\s+/g, " "), c => supported.has(c) ? c : "□");
  return chars.length > max ? chars.slice(0, max - 1).join("") + "…" : chars.join("");
}

const box = (style, ...children) => React.createElement("div", { style: { display: "flex", ...style } }, ...children);
const heading = label(title, 42);
const ink = "#17171A";
const accent = "#E8531F";
const paper = "#EFEBE3";
const row = { alignItems: "center", justifyContent: "space-between" };
const card = box({
  width: "100%", height: "100%", background: paper, color: ink, fontFamily: "Share",
  flexDirection: "column", padding: "46px 62px", fontSize: 29,
},
  box({ ...row, borderBottom: "3px solid", paddingBottom: 22 },
    box({ alignItems: "center" },
      box({ background: accent, width: 32, height: 32, marginRight: 16 }), label(site, 22)),
    box({ letterSpacing: 3 }, date)),
  box({ flexGrow: 1, alignItems: "center", fontSize: heading.length > 22 ? 67 : 88,
    lineHeight: 1.2, letterSpacing: -2, wordBreak: "break-all" }, heading),
  box({ ...row, borderTop: "2px solid", paddingTop: 23, fontSize: 26 },
    box({ alignItems: "center" },
      box({ background: ink, color: paper, padding: "7px 18px", marginRight: 20 }, "BY"), label(author, 18)),
    box({ alignItems: "center", letterSpacing: 2 }, minutes + " MIN",
      box({ marginLeft: 24 }, ...Array.from({ length: 14 }, () =>
        box({ width: 7, height: 36, background: accent, marginLeft: 7, transform: "skewX(-25deg)" }))))),
);
const image = new ImageResponse(card, {
  width: 1200, height: 630, fonts: [{ name: "Share", data: font, style: "normal", weight: 700 }],
});
process.stdout.write(Buffer.from(await image.arrayBuffer()));
