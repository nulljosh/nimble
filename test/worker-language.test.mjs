// Questions in other languages: the model is told to answer in the question's language, and an answer with no
// Latin letter or digit ("东京。") is an answer, not UNKNOWN.
import test from "node:test";
import assert from "node:assert/strict";
import worker, { ttlFor, TTL_CACHE, TTL_STABLE } from "../worker/worker.js";

const realFetch = globalThis.fetch;
test.after(() => { globalThis.fetch = realFetch; });

function ask(q, response, seen = []) {
  globalThis.fetch = async () => new Response(JSON.stringify({ query: { pages: [] } }), { status: 200 });
  const env = { RATE_LIMITER: { limit: async () => ({ success: true }) },
    AI: { run: async (_, opts) => { seen.push(opts.messages[0].content); return { response }; } } };
  return worker.fetch(new Request("https://w.example/", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ q }) }), env)
    .then((r) => r.json());
}

test("an answer in another script is kept", async () => {
  for (const [q, a] of [["日本的首都是哪里？", "东京。"], ["Какая столица Японии?", "Токио."], ["일본의 수도는 어디인가요?", "도쿄입니다."],
    ["जापान की राजधानी क्या है?", "टोक्यो।"], ["ਜਪਾਨ ਦੀ ਰਾਜਧਾਨੀ ਕੀ ਹੈ?", "ਟੋਕੀਓ।"]])
    assert.equal((await ask(q, a)).answer, a, q);
});

test("a reply with no letter or digit is still no answer", async () => {
  assert.equal((await ask("日本的首都是哪里？", "。")).answer, "UNKNOWN");
});

test("the prompt asks for the question's language", async () => {
  const seen = [];
  await ask("quelle est la capitale du japon", "Tokyo.", seen);
  assert.match(seen[0], /Answer in the language the question is written in/);
});

test("ttlFor: a question the English word list cannot read never gets the three-day TTL", () => {
  for (const q of ["谁是美国总统", "qui est le président de la france", "кто президент франции"]) assert.equal(ttlFor(q), TTL_CACHE, q);
  assert.equal(ttlFor("Capital of France, 1900?"), TTL_STABLE);
});
