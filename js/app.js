// 画面の操作。通信は一切しない。内容はこの端末の中（localStorage）にだけ残る。
(function () {
  "use strict";

  const { dsl, diagram, samples } = window.SeqMaker;
  const $ = (id) => document.getElementById(id);
  const STORE = "sequence-maker:text";
  const MAX_ZOOM = 1.8; // 登場者が少ない図を、画面で引き伸ばしすぎないための上限

  const source = $("source");
  const form = $("event-form");
  const state = { model: null, line: null, highlight: null, undo: [] };

  function load() {
    try {
      return localStorage.getItem(STORE);
    } catch {
      return null;
    }
  }

  function save(text) {
    try {
      localStorage.setItem(STORE, text);
      $("status").textContent = "この端末に自動保存しました";
    } catch {
      $("status").textContent = "自動保存できません。「テキストを保存」を使ってください";
    }
  }

  const events = () => state.model.items.filter((i) => i.type === "event");
  const current = () => events().find((e) => e.line === state.line) || null;

  function draw() {
    state.model = dsl.parse(source.value);
    if (!current()) state.line = null;
    if (!state.model.orgs.some((o) => o.id === state.highlight)) state.highlight = null;
    const svg = diagram.render(document, state.model, { selectedLine: state.line, highlight: state.highlight, roomy: true });
    svg.style.maxWidth = `${diagram.layout(state.model).width * MAX_ZOOM}px`;
    $("diagram").replaceChildren(svg);
    $("errors").replaceChildren(
      ...state.model.errors.map((e) => {
        const li = document.createElement("li");
        li.textContent = `${e.line + 1}行目: ${e.message}`;
        return li;
      }),
    );
  }

  function fillForm() {
    const e = current();
    for (const name of ["from", "to"]) {
      const select = form.elements[name];
      const before = select.value;
      select.replaceChildren(
        ...state.model.orgs.map((o) => new Option(o.name === o.id ? o.id : `${o.id}：${o.name}`, o.id)),
      );
      select.value = e ? e[name] : before || (state.model.orgs[name === "to" ? 1 : 0] || state.model.orgs[0] || {}).id;
    }
    form.elements.date.value = e ? e.date : "";
    form.elements.kind.value = e ? e.kind : "normal";
    form.elements.label.value = e ? e.label : "";
    form.elements.detail.value = e ? e.detail : "";
    $("form-title").textContent = e ? "出来事の編集" : "出来事の追加";
    $("submit").textContent = e ? "更新" : "追加";
    for (const id of ["up", "down", "delete", "new"]) $(id).hidden = !e;
  }

  function showDetail() {
    const e = current();
    const list = events();
    const at = list.indexOf(e);
    const add = (tag, value, className) => {
      const node = document.createElement(tag);
      node.textContent = value;
      if (className) node.className = className;
      return node;
    };
    const name = (id) => state.model.orgs.find((o) => o.id === id)?.name ?? id;
    $("detail").replaceChildren(
      ...(e
        ? [
            add("h3", `${at + 1}. ${e.date ? `${e.date}　` : ""}${name(e.from)} → ${name(e.to)}：${e.label}`),
            add("p", `区分：${dsl.KIND_LABEL[e.kind]}`, "hint"),
            ...(e.detail ? [add("p", e.detail)] : []),
          ]
        : [add("p", "図の行を選ぶと、ここに詳細を表示します。", "hint")]),
    );
    $("prev").disabled = at <= 0;
    $("next").disabled = at >= list.length - 1;
  }

  function refresh() {
    draw();
    fillForm();
    showDetail();
  }

  /** 前後の出来事を選び、見える位置まで図を送る */
  function step(delta) {
    const list = events();
    const next = list[list.indexOf(current()) + delta];
    if (!next) return;
    select(next.line);
    $("diagram").querySelector(`[data-line="${next.line}"]`).scrollIntoView({ block: "center", inline: "nearest" });
  }
  $("prev").addEventListener("click", () => step(-1));
  $("next").addEventListener("click", () => step(1));

  /** ボタンでの変更は、元に戻せるように直前の内容を残す */
  function change(text, line = state.line) {
    state.undo.push(source.value);
    if (state.undo.length > 100) state.undo.shift();
    source.value = text;
    state.line = line;
    $("undo").disabled = false;
    save(text);
    refresh();
  }

  function select(line) {
    state.line = line;
    refresh();
    if (line === null) return;
    const lines = source.value.split("\n");
    const start = lines.slice(0, line).join("\n").length + (line ? 1 : 0);
    source.setSelectionRange(start, start + lines[line].length);
  }

  source.addEventListener("input", () => {
    save(source.value);
    refresh();
  });

  $("diagram").addEventListener("click", (ev) => {
    const org = ev.target.closest("[data-org]");
    if (org) {
      const id = org.getAttribute("data-org");
      state.highlight = state.highlight === id ? null : id;
      return draw();
    }
    const row = ev.target.closest("[data-line]");
    if (row) select(Number(row.getAttribute("data-line")));
  });
  $("diagram").addEventListener("keydown", (ev) => {
    if (ev.key !== "Enter" && ev.key !== " ") return;
    ev.preventDefault();
    ev.target.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });

  form.addEventListener("submit", (ev) => {
    ev.preventDefault();
    const value = Object.fromEntries(new FormData(form));
    if (!value.from || !value.to) return window.alert("先に、テキストに「org 名前」で登場者を書いてください。");
    if (!value.label.trim()) return form.elements.label.focus();
    const line = dsl.formatEvent(value);
    if (current()) return change(dsl.replaceLine(source.value, state.line, line));
    if (events().length >= dsl.MAX_EVENTS) return window.alert(`出来事は${dsl.MAX_EVENTS}件までです。`);
    const next = `${source.value.replace(/\n*$/, "")}\n${line}\n`;
    change(next, null);
    form.elements.label.value = "";
    form.elements.detail.value = "";
  });

  $("up").addEventListener("click", () => move(-1));
  $("down").addEventListener("click", () => move(1));
  function move(delta) {
    const moved = dsl.moveEvent(source.value, state.line, delta);
    if (moved.line !== state.line) change(moved.text, moved.line);
  }
  $("delete").addEventListener("click", () => change(dsl.replaceLine(source.value, state.line, null), null));
  $("new").addEventListener("click", () => select(null));
  $("undo").addEventListener("click", () => {
    if (!state.undo.length) return;
    source.value = state.undo.pop();
    $("undo").disabled = !state.undo.length;
    state.line = null;
    save(source.value);
    refresh();
  });

  const picker = $("sample");
  picker.append(...samples.map((s) => new Option(s.name, s.id)));
  picker.addEventListener("change", () => {
    const sample = samples.find((s) => s.id === picker.value);
    picker.value = "";
    if (!sample) return;
    if (!window.confirm(`今の内容を「${sample.name}」に置き換えます。よろしいですか？（「元に戻す」で戻せます）`)) return;
    change(sample.text, null);
  });

  function fileName(extension) {
    const title = (state.model.title || "sequence").replace(/[\\/:*?"<>|]/g, "").slice(0, 40);
    return `${title}.${extension}`;
  }

  function download(blob, name) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  }

  const svgText = () => new XMLSerializer().serializeToString(diagram.render(document, state.model, { roomy: true }));

  $("save-text").addEventListener("click", () =>
    download(new Blob([source.value], { type: "text/plain;charset=utf-8" }), fileName("txt")),
  );
  $("save-svg").addEventListener("click", () =>
    download(new Blob([svgText()], { type: "image/svg+xml;charset=utf-8" }), fileName("svg")),
  );
  $("save-png").addEventListener("click", () => {
    const { width, height } = diagram.layout(state.model, true);
    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = width * 2;
      canvas.height = height * 2;
      canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
      canvas.toBlob((blob) => (blob ? download(blob, fileName("png")) : window.alert("図が大きすぎて画像にできません。")));
    };
    image.onerror = () => window.alert("画像にできませんでした。SVGで保存してください。");
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgText())}`;
  });
  $("print").addEventListener("click", () => window.print());
  // 印刷の直前に、ページごとの図を作る（Ctrl+P でも同じになる）
  window.addEventListener("beforeprint", () => {
    $("pages").replaceChildren(
      ...diagram.paginate(state.model).map(({ model, start }) => {
        const page = document.createElement("div");
        page.className = "page";
        const svg = diagram.render(document, model, { highlight: state.highlight, start });
        const { width } = diagram.layout(model);
        svg.setAttribute("width", `${(100 * width) / Math.max(width, diagram.PAGE_MIN_WIDTH)}%`);
        svg.removeAttribute("height");
        page.append(svg);
        return page;
      }),
    );
  });
  window.addEventListener("afterprint", () => $("pages").replaceChildren());

  $("open").addEventListener("click", () => $("file").click());
  $("file").addEventListener("change", async () => {
    const file = $("file").files[0];
    $("file").value = "";
    if (!file) return;
    if (file.size > 200000) return window.alert("ファイルが大きすぎます。");
    change((await file.text()).replace(/^﻿/, "").replace(/\r\n/g, "\n"), null);
  });

  // 左メニュー（テキストと入力欄）の開閉。選んだ方を覚えておく。初めは、幅の狭い画面では閉じておく
  const PANEL = "sequence-maker:editor";
  function showEditor(open) {
    document.body.classList.toggle("editing", open);
    $("toggle-editor").textContent = open ? "◀ メニューを閉じる" : "▶ メニューを開く";
    $("toggle-editor").setAttribute("aria-expanded", String(open));
  }
  $("toggle-editor").addEventListener("click", () => {
    const open = !document.body.classList.contains("editing");
    showEditor(open);
    try {
      localStorage.setItem(PANEL, open ? "1" : "0");
    } catch {
      // 覚えられなくても表示の切り替えはできる
    }
  });
  let panel = null;
  try {
    panel = localStorage.getItem(PANEL);
  } catch {
    // 保存を使えない場合は画面の幅で決める
  }
  showEditor(panel ? panel === "1" : window.innerWidth >= 1500);

  // AIに図のテキストを書いてもらうためのプロンプト。AIへの送信は利用者が自分で行う
  const PROMPT = `下記の【内容】を、「シーケンス図メーカー」の書き方でテキストにしてください。
出力は\`\`\`で囲んだテキストだけにしてください。説明文は不要です。
書かれていない事実や日付は、補わないでください。

【内容】
（ここに出来事を書いてください）

【書き方】
title 図の題名
source 出典（任意）
org 記号 : 表示名 / 補足
== 区切りの見出し ==
日付 送り手 -> 受け手 : 内容 | 詳細

矢印の種類
->  通常のやり取り
!>  問題となる行為
=>  対応・判断
..> 予定・未確定

決まり
- 1行に1つの出来事を、起きた順に書く
- org の記号は、空白や : | を含まない短い名前にする。登場者は${dsl.MAX_ORGS}まで
- 出来事は${dsl.MAX_EVENTS}件まで
- 日付は空白を入れずに書く（省略できる）
- 内容は短くし、長い説明は | の後ろの詳細に書く
- # で始まる行はメモ`;
  $("ai-prompt").value = PROMPT;
  $("ai-open").addEventListener("click", () => {
    $("ai-copy").textContent = "プロンプトをコピー";
    $("ai-help").showModal();
    $("ai-prompt").scrollTop = 0;
  });
  $("ai-close").addEventListener("click", () => $("ai-help").close());
  $("ai-copy").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(PROMPT);
      $("ai-copy").textContent = "コピーしました";
    } catch {
      $("ai-prompt").select();
      $("ai-copy").textContent = "選択した文章を Ctrl+C でコピーしてください";
    }
  });

  source.value = load() ?? samples[0].text;
  refresh();
})();
