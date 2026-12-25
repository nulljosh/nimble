// The question exam put to a local model alone: no Wikipedia text, no math engine, no live cards and no backup answers.
// Same questions and grading as test/exam.js. Not part of `npm test`.  Run:  npm run exam:alone   (Samantha on :8000)
// BASE and MODEL grade another OpenAI-style server or model, like a distilled one.
// Leaves out what the app answers without a model, and the few questions whose pattern accepts any words.
// Exit code 1 under 95%, the bar for Samantha to ship inside the Mac app (roadmap.md, #29).
// BAR=90 is the bar for a small on-device model (#26); the command is in docs/BENCHMARK.md.
const fs = require("fs"), path = require("path");
const E = require("../docs/engine.js");
const BASE = process.env.BASE || "http://localhost:8000", MODEL = process.env.MODEL || "Qwen3.5-9B-OptiQ-4bit";
const BAR = Number(process.env.BAR || 95);
const SYSTEM = "Answer in one short factual sentence. No preamble, no markdown. Answer in the language the question is written in, even when the reference text is in another. If you do not know, reply exactly UNKNOWN, in any language."; // as in docs/engine.js
const src = fs.readFileSync(path.join(__dirname, "exam.js"), "utf8");
const Q = eval(src.slice(src.indexOf("const Q=[") + 8, src.indexOf("];\n(async") + 1));
const needsModel = async (q, re) => re.source !== "\\w+" && !/^weather in /.test(q) && !E.currencyExpr(q) && !E.siteHost(q)
  && !(await E.identity(q)) && (await E.answer(q, { privateMode: true })).kind === "private-nopack";
async function ask(q) {
  const r = await fetch(BASE + "/v1/chat/completions", {
    method: "POST", headers: { "Content-Type": "application/json" }, signal: AbortSignal.timeout(120000), // the first answer waits for the model to load
    body: JSON.stringify({ model: MODEL, max_tokens: 256, chat_template_kwargs: { enable_thinking: false }, messages: [{ role: "system", content: SYSTEM }, { role: "user", content: q }] }),
  });
  if (!r.ok) throw new Error(`${BASE} said ${r.status}`);
  return ((await r.json()).choices?.[0]?.message?.content || "").trim();
}
(async () => {
  let pass = 0, asked = 0;
  for (const [q, re] of Q) {
    if (!(await needsModel(q, re))) continue;
    const text = await ask(q), ok = re.test(text);
    asked++; pass += ok;
    console.log(`${ok ? "PASS" : "FAIL"} | ${q} => ${text.slice(0, 120).replace(/\n/g, " ")}`);
  }
  console.log(`\n${pass}/${asked} pass alone (${(100 * pass / asked).toFixed(1)}%, ${MODEL}). The bar is ${BAR}%.`);
  process.exit(100 * pass / asked >= BAR ? 0 : 1);
})().catch((e) => { console.error(`No score: ${e.message}`); process.exit(1); });
