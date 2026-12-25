// シーケンス図の配置と描画。書き出しでも同じ見た目になるよう、色はSVGの属性に直接書く。
(function (global) {
  "use strict";

  const NS = "http://www.w3.org/2000/svg";
  const GUTTER = 150; // 左端の日付と番号
  const COLUMN = 156;
  const PAD = 16;
  const FONT = '"Hiragino Sans","Yu Gothic UI","Meiryo",sans-serif';
  // 色は「問題となる行為」の赤と「対応・判断」の青だけ。ほかは灰色にして、予定は点線で区別する
  const COLOR = { normal: "#6b7280", problem: "#b91c1c", response: "#1d4ed8", planned: "#6b7280" };
  const NAVY = "#003682";

  const charWidth = (ch, size) => (ch.charCodeAt(0) < 0x80 ? 0.58 : 1) * size;
  const textWidth = (text, size) => [...text].reduce((w, ch) => w + charWidth(ch, size), 0);

  /** 幅に収まるように折り返す */
  function wrap(text, size, max) {
    const lines = [];
    let line = "";
    for (const ch of text) {
      if (line && textWidth(line + ch, size) > max) {
        lines.push(line);
        line = "";
      }
      line += ch;
    }
    if (line) lines.push(line);
    return lines;
  }

  // roomy は画面と書き出し用の広い下余白。印刷は1ページに収めるため詰める
  function layout(model, roomy = false) {
    const width = GUTTER + COLUMN * Math.max(model.orgs.length, 1) + PAD;
    const columns = model.orgs.map((org, i) => ({ org, x: GUTTER + COLUMN * i + COLUMN / 2 }));
    const xOf = new Map(columns.map((c) => [c.org.id, c.x]));
    const title = model.title ? wrap(model.title, 18, width - PAD * 2) : [];
    const headTop = PAD + title.length * 26 + (title.length ? 8 : 0);
    const nameLines = columns.map((c) => ({
      name: wrap(c.org.name, 13, COLUMN - 20),
      sub: wrap(c.org.sub, 11, COLUMN - 20),
    }));
    const headHeight = Math.max(40, ...nameLines.map((n) => 16 + n.name.length * 17 + n.sub.length * 14));
    let top = headTop + headHeight + 12;
    const bands = [];
    const rows = [];

    for (const item of model.items) {
      if (item.type === "phase") {
        bands.push({ name: item.name, y: top });
        top += 34;
        continue;
      }
      const fromX = xOf.get(item.from);
      const toX = xOf.get(item.to);
      const self = fromX === toX;
      const max = self ? COLUMN - 44 : Math.max(Math.abs(toX - fromX) - 16, COLUMN - 16);
      const lines = wrap(item.label, 13, max);
      const height = Math.max(42, 20 + lines.length * 17 + (self ? 10 : 0));
      rows.push({ event: item, number: rows.length + 1, top, height, fromX, toX, lines });
      top += height;
    }
    const sourceLines = model.source ? wrap(model.source, 11, width - PAD * 2) : [];
    const legendTop = top + (roomy ? 48 : 22); // 最後の行と凡例の間をあける
    const sourceTop = legendTop + (roomy ? 62 : 28);
    const height = sourceTop + sourceLines.length * 16 + (roomy ? 16 : 6);
    const lineEnd = top + 4; // 登場者の縦線はここまで
    return { width, height, title, headTop, headHeight, columns, nameLines, bands, rows, legendTop, sourceTop, sourceLines, lineEnd };
  }

  // A4横の印刷できる範囲（281mm × 194mm）の縦横比
  const PAGE_RATIO = 194 / 281;
  const PAGE_MIN_WIDTH = 900; // 登場者が少ない図を、大きく引き伸ばさないための下限
  const SHRINK = 1.3; // この割合までのはみ出しは、縮小して1枚に収める

  /** 印刷用に、行の途中で切れないようにページへ分ける */
  function paginate(model) {
    const whole = layout(model);
    const capacity = Math.max(whole.width, PAGE_MIN_WIDTH) * PAGE_RATIO;
    if (whole.height <= capacity * SHRINK) return [{ model, start: 0 }];

    const room = capacity - layout({ ...model, items: [] }).height; // 題名・登場者・凡例を除いた高さ
    const heights = new Map(whole.rows.map((r) => [r.event, r.height]));
    const pages = [];
    let items = [];
    let used = 0;
    let start = 0;
    let count = 0;
    let phase = null;

    model.items.forEach((item, i) => {
      const isPhase = item.type === "phase";
      const height = isPhase ? 34 : heights.get(item);
      // 見出しだけがページの末尾に残らないように、次の行と一緒に送る
      const next = model.items[i + 1];
      const need = height + (isPhase && next && next.type === "event" ? heights.get(next) : 0);
      if (items.some((x) => x.type === "event") && used + need > room) {
        pages.push({ model: { ...model, items }, start });
        start = count;
        items = [];
        used = 0;
        if (!isPhase && phase) {
          items.push({ type: "phase", name: `${phase.name}（続き）` });
          used = 34;
        }
      }
      items.push(item);
      used += height;
      if (isPhase) phase = item;
      else count += 1;
    });
    pages.push({ model: { ...model, items }, start });
    return pages;
  }

  function el(doc, parent, name, attrs, text) {
    const node = doc.createElementNS(NS, name);
    for (const [key, value] of Object.entries(attrs || {})) node.setAttribute(key, String(value));
    if (text !== undefined) node.textContent = text;
    if (parent) parent.appendChild(node);
    return node;
  }

  function render(doc, model, view) {
    const { selectedLine = null, highlight = null, start = 0, roomy = false } = view || {};
    const L = layout(model, roomy);
    const svg = el(doc, null, "svg", {
      xmlns: NS,
      viewBox: `0 0 ${L.width} ${L.height}`,
      width: L.width,
      height: L.height,
      "font-family": FONT,
    });
    el(doc, svg, "rect", { x: 0, y: 0, width: L.width, height: L.height, fill: "#ffffff" });
    const text = (parent, x, y, value, attrs) => el(doc, parent, "text", { x, y, fill: "#111827", ...attrs }, value);

    L.title.forEach((line, i) => text(svg, PAD, PAD + 18 + i * 26, line, { "font-size": 18, "font-weight": 700 }));

    const bottom = L.lineEnd;
    L.columns.forEach((c, i) => {
      el(doc, svg, "line", {
        x1: c.x, x2: c.x, y1: L.headTop + L.headHeight, y2: bottom,
        stroke: "#d1d5db", "stroke-width": 1.5, "stroke-dasharray": "5 5",
      });
      const on = highlight === c.org.id;
      const g = el(doc, svg, "g", { "data-org": c.org.id, tabindex: 0, role: "button", cursor: "pointer" });
      el(doc, g, "rect", {
        x: c.x - COLUMN / 2 + 6, y: L.headTop, width: COLUMN - 12, height: L.headHeight,
        rx: 8, fill: on ? NAVY : "#e8edf4",
      });
      const n = L.nameLines[i];
      let y = L.headTop + (L.headHeight - n.name.length * 17 - n.sub.length * 14) / 2 + 13;
      for (const line of n.name) {
        text(g, c.x, y, line, { "font-size": 13, "font-weight": 700, "text-anchor": "middle", fill: on ? "#ffffff" : "#111827" });
        y += 17;
      }
      for (const line of n.sub) {
        text(g, c.x, y, line, { "font-size": 11, "text-anchor": "middle", fill: on ? "#ffffff" : "#4b5563" });
        y += 14;
      }
    });

    for (const band of L.bands) {
      el(doc, svg, "rect", { x: PAD / 2, y: band.y, width: L.width - PAD, height: 24, rx: 4, fill: "#eef1f6" });
      text(svg, PAD + 2, band.y + 17, `■ ${band.name}`, { "font-size": 13 });
    }

    for (const row of L.rows) {
      const e = row.event;
      const color = COLOR[e.kind];
      const dim = highlight !== null && e.from !== highlight && e.to !== highlight;
      const g = el(doc, svg, "g", { "data-line": e.line, tabindex: 0, role: "button", cursor: "pointer", opacity: dim ? 0.18 : 1 });
      el(doc, g, "title", {}, `${e.date} ${e.label}${e.detail ? `\n${e.detail}` : ""}`);
      el(doc, g, "rect", {
        x: PAD / 2, y: row.top, width: L.width - PAD, height: row.height, rx: 4,
        fill: "transparent",
      });
      const y = row.top + row.height - 13;
      const picked = e.line === selectedLine;
      el(doc, g, "circle", { cx: GUTTER - 18, cy: y - 4, r: picked ? 14 : 11, fill: color });
      text(g, GUTTER - 18, y, String(row.number + start), { "font-size": picked ? 13 : 11, "font-weight": 700, "text-anchor": "middle", fill: "#ffffff" });
      wrap(e.date, 11.5, GUTTER - 44).slice(0, 2).forEach((line, i) =>
        text(g, PAD, y + i * 13, line, { "font-size": 11.5, fill: "#4b5563" }),
      );
      const stroke = { stroke: color, "stroke-width": e.line === selectedLine ? 4 : 2, fill: "none", "stroke-dasharray": e.kind === "planned" ? "7 5" : "none" };
      const head = (x, hy, dir) =>
        el(doc, g, "path", {
          d: `M${x} ${hy} l${-10 * dir} -5 v10 z`, fill: color,
          ...(e.line === selectedLine ? { stroke: color, "stroke-width": 2.5, "stroke-linejoin": "round" } : {}),
        });
      const label = { "font-size": 13, "font-weight": 600, fill: e.kind === "normal" ? "#111827" : color };
      if (row.fromX === row.toX) {
        const x = row.fromX;
        el(doc, g, "path", { d: `M${x} ${y - 14} h28 v14 h-26`, ...stroke });
        head(x + 2, y, -1);
        row.lines.forEach((line, i) => text(g, x + 34, y - 6 - (row.lines.length - 1 - i) * 17, line, label));
      } else {
        const dir = row.toX > row.fromX ? 1 : -1;
        el(doc, g, "circle", { cx: row.fromX, cy: y, r: 4, fill: color });
        el(doc, g, "line", { x1: row.fromX, x2: row.toX - 9 * dir, y1: y, y2: y, ...stroke });
        head(row.toX - 2 * dir, y, dir);
        const mid = (row.fromX + row.toX) / 2;
        row.lines.forEach((line, i) =>
          text(g, mid, y - 7 - (row.lines.length - 1 - i) * 17, line, {
            ...label,
            "text-anchor": "middle",
            stroke: "#ffffff",
            "stroke-width": 4,
            "paint-order": "stroke",
          }),
        );
      }
    }

    let x = PAD;
    for (const [kind, name] of Object.entries(global.SeqMaker.dsl.KIND_LABEL)) {
      el(doc, svg, "line", {
        x1: x, x2: x + 22, y1: L.legendTop, y2: L.legendTop, stroke: COLOR[kind], "stroke-width": 3,
        "stroke-dasharray": kind === "planned" ? "6 4" : "none",
      });
      text(svg, x + 28, L.legendTop + 4, name, { "font-size": 11 });
      x += 28 + textWidth(name, 11) + 20;
    }
    L.sourceLines.forEach((line, i) => text(svg, PAD, L.sourceTop + i * 16, line, { "font-size": 11, fill: "#4b5563" }));
    return svg;
  }

  global.SeqMaker.diagram = { layout, render, wrap, paginate, PAGE_MIN_WIDTH };
})(typeof window !== "undefined" ? window : globalThis);
