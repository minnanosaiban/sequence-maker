// テキスト（DSL）の読み取りと書き出し。画面に依存しない。
(function (global) {
  "use strict";

  const ARROWS = { "->": "normal", "!>": "problem", "=>": "response", "..>": "planned" };
  const ARROW_OF = { normal: "->", problem: "!>", response: "=>", planned: "..>" };
  const KIND_LABEL = { normal: "通常のやり取り", problem: "問題となる行為", response: "対応・判断", planned: "予定・未確定" };
  const MAX_ORGS = 10;
  const MAX_EVENTS = 200;

  const EVENT = /^(?:(\S+)\s+)?([^\s:：|]+?)\s*(->|!>|=>|\.\.>)\s*([^\s:：|]+)\s*[:：]\s*(.*)$/;

  function parse(text) {
    const model = { title: "", source: "", orgs: [], items: [], errors: [] };
    const byId = new Map();
    const fail = (line, message) => model.errors.push({ line, message });
    let events = 0;

    function org(id, line) {
      if (byId.has(id)) return byId.get(id);
      if (model.orgs.length >= MAX_ORGS) {
        fail(line, `登場者は${MAX_ORGS}まで（${id}）`);
        return null;
      }
      const made = { id, name: id, sub: "" };
      byId.set(id, made);
      model.orgs.push(made);
      return made;
    }

    String(text).split(/\r?\n/).forEach((raw, line) => {
      const s = raw.trim();
      let m;
      if (!s || s.startsWith("#")) return;
      if ((m = s.match(/^title\s+(.+)$/))) return void (model.title = m[1]);
      if ((m = s.match(/^source\s+(.+)$/))) return void (model.source = m[1]);
      if ((m = s.match(/^org\s+([^\s:：|]+)(?:\s*[:：]\s*(.*))?$/))) {
        const made = org(m[1], line);
        if (!made) return;
        const [name, ...sub] = (m[2] || "").split("/");
        made.name = name.trim() || made.id;
        made.sub = sub.join("/").trim();
        return;
      }
      if ((m = s.match(/^==\s*(.*?)\s*=*$/))) return void model.items.push({ type: "phase", name: m[1], line });
      if ((m = s.match(EVENT))) {
        const [, date = "", from, arrow, to, rest] = m;
        const [label, ...detail] = rest.split("|");
        if (events >= MAX_EVENTS) return fail(line, `出来事は${MAX_EVENTS}件まで`);
        if (!org(from, line) || !org(to, line)) return;
        events += 1;
        model.items.push({
          type: "event",
          date,
          from,
          to,
          kind: ARROWS[arrow],
          label: label.trim(),
          detail: detail.join("|").trim(),
          line,
        });
        return;
      }
      fail(line, "書き方を読み取れません");
    });
    return model;
  }

  // 改行と区切り記号は、行の形が崩れないように置き換える
  const clean = (value) => String(value).replace(/[\r\n]+/g, " ").trim();

  function formatEvent(e) {
    const date = clean(e.date).replace(/\s+/g, "");
    const detail = clean(e.detail);
    return `${date ? `${date} ` : ""}${e.from} ${ARROW_OF[e.kind]} ${e.to} : ${clean(e.label).replace(/\|/g, "／")}${
      detail ? ` | ${detail}` : ""
    }`;
  }

  function replaceLine(text, line, next) {
    const lines = text.split("\n");
    if (next === null) lines.splice(line, 1);
    else lines[line] = next;
    return lines.join("\n");
  }

  /** 出来事を、前後の出来事の行と入れ替える */
  function moveEvent(text, line, delta) {
    const events = parse(text).items.filter((i) => i.type === "event");
    const at = events.findIndex((e) => e.line === line);
    const other = events[at + delta];
    if (at < 0 || !other) return { text, line };
    const lines = text.split("\n");
    [lines[line], lines[other.line]] = [lines[other.line], lines[line]];
    return { text: lines.join("\n"), line: other.line };
  }

  global.SeqMaker = global.SeqMaker || {};
  global.SeqMaker.dsl = { parse, formatEvent, replaceLine, moveEvent, KIND_LABEL, MAX_ORGS, MAX_EVENTS };
})(typeof window !== "undefined" ? window : globalThis);
