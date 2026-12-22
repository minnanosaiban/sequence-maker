const test = require("node:test");
const assert = require("node:assert");
require("../js/dsl.js");
require("../js/diagram.js");
require("../js/samples.js");

const { dsl, diagram, samples } = globalThis.SeqMaker;

test("例はすべて誤りなく読める", () => {
  for (const s of samples) assert.deepStrictEqual(dsl.parse(s.text).errors, [], s.name);
  const ibiden = dsl.parse(samples[0].text);
  assert.strictEqual(ibiden.orgs.length, 6);
  assert.strictEqual(ibiden.items.filter((i) => i.type === "event").length, 13);
});

test("出来事の行は、書き出して読み直しても同じ", () => {
  const event = { date: "2010.9", from: "P", to: "上司", kind: "problem", label: "相談: a|b", detail: "詳細\n二行目" };
  const got = dsl.parse(dsl.formatEvent(event)).items[0];
  assert.deepStrictEqual(
    [got.date, got.from, got.to, got.kind, got.label, got.detail],
    ["2010.9", "P", "上司", "problem", "相談: a／b", "詳細 二行目"],
  );
});

test("日付なし・詰めた書き方・読めない行", () => {
  const model = dsl.parse("A->B:x\nこれは何\nB..>A：予定");
  assert.deepStrictEqual(model.items.map((i) => [i.date, i.kind]), [["", "normal"], ["", "planned"]]);
  assert.deepStrictEqual(model.errors.map((e) => e.line), [1]);
});

test("登場者は10まで", () => {
  const text = Array.from({ length: 12 }, (_, i) => `org o${i}`).join("\n");
  assert.strictEqual(dsl.parse(text).orgs.length, 10);
});

test("並べ替えは出来事の行どうしを入れ替える", () => {
  const text = "A -> B : 1\n== x ==\nA -> B : 2";
  assert.strictEqual(dsl.moveEvent(text, 0, 1).text, "A -> B : 2\n== x ==\nA -> B : 1");
  assert.strictEqual(dsl.moveEvent(text, 0, -1).text, text);
});

test("長い内容は折り返し、行が高くなる", () => {
  const L = diagram.layout(dsl.parse(`A -> B : ${"あ".repeat(40)}`));
  assert.ok(L.rows[0].lines.length > 1);
  assert.strictEqual(L.rows[0].lines.join(""), "あ".repeat(40));
});

test("印刷のページ分け：行を落とさず、見出しを末尾に残さない", () => {
  const lines = ["== 一 =="];
  for (let i = 0; i < 40; i++) lines.push(`A -> B : ${i}`, ...(i === 19 ? ["== 二 =="] : []));
  const model = dsl.parse(lines.join("\n"));
  const pages = diagram.paginate(model);
  assert.ok(pages.length > 1);
  const labels = pages.flatMap((p) => p.model.items.filter((i) => i.type === "event").map((i) => i.label));
  assert.deepStrictEqual(labels, Array.from({ length: 40 }, (_, i) => String(i)));
  for (const [n, p] of pages.entries()) {
    assert.strictEqual(p.model.items.at(-1).type, "event");
    assert.strictEqual(p.model.items[0].type, "phase");
    assert.strictEqual(p.start, Number(p.model.items.find((i) => i.type === "event").label), `page ${n}`);
  }
  assert.strictEqual(diagram.paginate(dsl.parse(samples[0].text)).length, 1);
});
