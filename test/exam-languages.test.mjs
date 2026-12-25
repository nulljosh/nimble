// The translated exam covers every UI language, its key is sound, and the worker lets a non-Latin answer through.
// Offline: Wikipedia and Workers AI are stubbed. The live run is `npm run exam:languages`.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import exam from "./exam-languages.js";
import worker from "../worker/worker.js";

const { QUESTIONS, examFor, grade } = exam;
const { locales } = JSON.parse(readFileSync(new URL("../i18n/strings.json", import.meta.url), "utf8"))._meta;

const realFetch = globalThis.fetch;
test.after(() => { globalThis.fetch = realFetch; });

test("every UI language has the same 147 questions, none empty or repeated", () => {
  assert.deepEqual(Object.keys(QUESTIONS).sort(), [...locales].sort());
  for (const l of locales) {
    const Q = examFor(l);
    assert.equal(Q.length, 147, l);
    assert.equal(new Set(Q.map(([q]) => q.trim()).filter(Boolean)).size, 147, l);
    for (const [q, re] of Q) assert.ok(re instanceof RegExp, `${l} "${q}" has no answer`);
  }
});

test("no question gives its own answer away", () => {
  for (const l of locales) for (const [q, re] of examFor(l)) assert.equal(grade(re, q), false, `${l} "${q}"`);
});

test("an answer counts in its own script, with its own digits, and a wrong one does not", () => {
  const key = (l, n) => examFor(l)[n - 1][1];
  for (const [l, paris] of Object.entries({ zh: "巴黎。", ja: "パリです。", ko: "파리입니다.", ru: "Париж.", hi: "पेरिस।", pa: "ਪੈਰਿਸ।", pl: "Paryż." })) assert.ok(grade(key(l, 23), paris), l);
  assert.equal(grade(key("ja", 23), "Paris."), false);
  assert.ok(grade(key("hi", 1), "१९४५ में।"));
  assert.ok(grade(key("pa", 1), "੧੯੪੫ ਵਿੱਚ।"));
  assert.ok(grade(key("pa", 39), "ਪ੍ਰਸ਼ਾਂਤ ਮਹਾਂਸਾਗਰ।"));
  assert.equal(grade(key("fr", 11), "Il y en a 2060."), false);
  // Questions 41 to 147 live in test/languages: a few along the way show the questions and the key stay in step.
  assert.ok(grade(key("de", 48), "7! = 5.040"));
  assert.ok(grade(key("hi", 74), "लगभग 3,84,400 किलोमीटर।"));
  assert.ok(grade(key("ja", 69), "約30万キロメートル毎秒です。"));
  for (const [l, brasilia] of Object.entries({ fr: "Brasilia.", zh: "巴西利亚。", ja: "ブラジリアです。", ko: "브라질리아입니다.", ru: "Бразилиа.", hi: "ब्रासीलिया।", pa: "ਬ੍ਰਾਸੀਲੀਆ।" })) assert.ok(grade(key(l, 127), brasilia), l);
  for (const [l, page] of Object.entries({ tr: "Larry Page.", zh: "拉里·佩奇。", ja: "ラリー・ペイジです。", ko: "래리 페이지입니다.", ru: "Ларри Пейдж.", hi: "लैरी पेज।", pa: "ਲੈਰੀ ਪੇਜ।" })) assert.ok(grade(key(l, 147), page), l);
});

test("the worker keeps an answer with no Latin letter or digit", async () => {
  const ask = async (q, response) => {
    globalThis.fetch = async () => new Response(JSON.stringify({ batchcomplete: true }), { status: 200 });
    const env = { RATE_LIMITER: { limit: async () => ({ success: true }) }, AI: { run: async () => ({ response }) } };
    const req = new Request("https://w.example/", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ q }) });
    return (await (await worker.fetch(req, env)).json()).answer;
  };
  assert.equal(await ask("法国的首都是哪里？", "巴黎。"), "巴黎。");
  assert.equal(await ask("जापान की राजधानी क्या है?", "टोक्यो।"), "टोक्यो।");
  assert.equal(await ask("Какой город является столицей Японии?", "Токио."), "Токио.");
  assert.equal(await ask("ما هي عاصمة فرنسا؟", "باريس."), "باريس.");
  assert.equal(await ask("מהי בירת צרפת?", "פריז."), "פריז.");
  assert.equal(await ask("法国的首都是哪里？", "*"), "UNKNOWN");
});
