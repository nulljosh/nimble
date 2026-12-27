// The offline Wikipedia pack: lookup scoring on a small fixture (never the real pack), the offline answer,
// and proof that online answers are unchanged when no pack is loaded.
const test = require("node:test"), assert = require("node:assert/strict");
const path = require("node:path");
globalThis.localStorage = { getItem: (k) => (k === "nimble.aiConsent" ? "yes" : null), setItem() {}, removeItem() {} };
const E = require("../docs/engine.js");
const PACK = require(path.join(__dirname, "fixtures", "offline-pack.json"));

const realFetch = globalThis.fetch;
const realOnLine = Object.getOwnPropertyDescriptor(globalThis.navigator, "onLine");
function setOnline(v) {
  Object.defineProperty(globalThis.navigator, "onLine", { value: v, configurable: true });
}
test.afterEach(() => {
  globalThis.fetch = realFetch;
  if (realOnLine) Object.defineProperty(globalThis.navigator, "onLine", realOnLine);
  else delete globalThis.navigator.onLine;
});
const down = () => { globalThis.fetch = async () => { throw new Error("network down"); }; };

test("capital of france maps to France or Paris", () => {
  const hit = E.packSearch("capital of france", PACK);
  assert.ok(hit, "a hit");
  assert.ok(["France", "Paris"].includes(hit.entry.t), hit.entry.t);
});

test("who wrote hamlet maps to Hamlet or William Shakespeare", () => {
  const hit = E.packSearch("who wrote hamlet", PACK);
  assert.ok(hit, "a hit");
  assert.ok(["Hamlet", "William Shakespeare"].includes(hit.entry.t), hit.entry.t);
});

test("a gibberish query is not in the pack", () => {
  assert.equal(E.packSearch("zqxv blorptastic flimflam", PACK), null);
  assert.equal(E.packSearch("", PACK), null);
  assert.equal(E.packSearch("who is the", PACK), null, "only stop words");
});

test("a pack hit carries the entry's text, its link and the build date", () => {
  const a = E.packAnswer("what is water", PACK);
  assert.equal(a.kind, "pack");
  assert.equal(a.title, "Water");
  assert.equal(a.text, PACK.entries[4].e.split(/(?<=[.!?])\s+/)[0], "no sentence overlaps the question, so the first sentence");
  assert.equal(a.url, "https://en.wikipedia.org/wiki/Water");
  assert.equal(a.asOf, "2026-09-30");
  assert.equal(a.src, "Offline pack · Wikipedia (CC BY-SA)");
});

test("offline with a pack: the pack answers, and a miss says so", async () => {
  setOnline(false);
  const hit = await E.answer("who wrote hamlet", { pack: PACK });
  assert.equal(hit.kind, "pack");
  assert.ok(["Hamlet", "William Shakespeare"].includes(hit.title));
  const miss = await E.answer("zqxv blorptastic flimflam", { pack: PACK });
  assert.equal(miss.kind, "pack-miss");
});

test("offline with a pack: math still computes before the pack is asked", async () => {
  setOnline(false);
  const m = await E.answer("2 + 2", { pack: PACK });
  assert.equal(m.kind, "math");
});

test("offline without a pack: the old offline message, unchanged", async () => {
  setOnline(false);
  assert.deepEqual(await E.answer("who wrote hamlet"), { kind: "offline" });
  assert.deepEqual(await E.answer("who wrote hamlet", { pack: null }), { kind: "offline" });
});

test("online with every source failing and no pack: none, as before", async () => {
  setOnline(true);
  down();
  assert.deepEqual(await E.answer("who wrote hamlet", { ifUnset: "no" }), { kind: "none" });
});

test("online with every source failing and a pack: the pack answers", async () => {
  setOnline(true);
  down();
  const a = await E.answer("who wrote hamlet", { ifUnset: "no", pack: PACK });
  assert.equal(a.kind, "pack");
});

test("online and a source answers: the pack is never used", async () => {
  setOnline(true);
  globalThis.fetch = async (url) => {
    if (String(url).includes("?ddg=")) return { ok: true, json: async () => ({ AbstractText: "Hamlet is a tragedy by Shakespeare.", AbstractURL: "https://en.wikipedia.org/wiki/Hamlet", Heading: "Hamlet" }) };
    return { ok: false };
  };
  const a = await E.answer("who wrote hamlet", { ifUnset: "no", pack: PACK });
  assert.notEqual(a.kind, "pack");
});

// The real pack (the file the page downloads). Answers must come from it or be an honest miss, never a guess.
const zlib = require("node:zlib"), fs = require("node:fs");
const REAL = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(__dirname, "..", "docs", "pack", "wikipedia-top-v1.json.gz"))).toString("utf8"));

test("real pack: capital of france names Paris", () => {
  const a = E.packAnswer("capital of france", REAL);
  assert.ok(a, "in the pack");
  assert.match(a.text, /Paris/);
});

test("real pack: population of japan gives a population figure, or an honest miss", () => {
  const a = E.packAnswer("population of japan", REAL);
  if (a) assert.match(a.text, /population[^.]*\d|\d[^.]*population/i, a.text);
  else assert.equal(a, null);
});

test("real pack: who founded apple names Jobs or Wozniak", () => {
  const a = E.packAnswer("who founded apple", REAL);
  assert.ok(a, "Apple Inc. is in the pack");
  assert.match(a.text, /Jobs|Wozniak/);
});

test("real pack: who wrote hamlet names Hamlet or Shakespeare, or misses honestly", () => {
  const a = E.packAnswer("who wrote hamlet", REAL);
  if (a) assert.match(a.text, /Hamlet|Shakespeare/, a.text);
  else assert.equal(a, null); // Hamlet is not among the top pageview lists
});

test("real pack: what is water is never a guess from another title", () => {
  const a = E.packAnswer("what is water", REAL);
  if (a) assert.match(a.text, /water/i, a.text);
  assert.ok(!a || !/Way of Water/.test(a.title), "Avatar is not an answer about water");
});

test("real pack: who is albert einstein names Einstein", () => {
  const a = E.packAnswer("who is albert einstein", REAL);
  assert.ok(a, "in the pack");
  assert.match(a.text, /Einstein/);
});

test("real pack: the freshness label is the app's short date, not ISO", () => {
  assert.match(E.asOfLabel(REAL.builtAt, true), /^[A-Z][a-z]{2} \d{1,2}$/);
  assert.ok(!/\d{4}-\d{2}-\d{2}/.test(E.asOfLabel(REAL.builtAt, true)));
});

test("real pack: an answer is at most two sentences and never has double spaces", () => {
  for (const q of ["capital of france", "who is albert einstein", "population of japan"]) {
    const a = E.packAnswer(q, REAL);
    if (a) assert.ok(!/  /.test(a.text) && a.text.split(/(?<=[.!?])\s+/).length <= 3, q);
  }
});

test("real pack: when was albert einstein born never gives the 1921 prize year", () => {
  const a = E.packAnswer("when was albert einstein born", REAL);
  assert.ok(!a || !/1921/.test(a.text), a && a.text);
  if (a) assert.match(a.text, /1879|born/i);
});

test("real pack: when was apple founded names 1976", () => {
  const a = E.packAnswer("when was apple founded", REAL);
  assert.ok(a, "Apple Inc. is in the pack");
  assert.match(a.text, /1976/);
});

test("the web's relation table has no population rule: the pack keeps its own", () => {
  assert.equal(E.relationOf("population of japan"), null);
  const a = E.packAnswer("population of japan", REAL);
  assert.ok(a === null || a.kind === "pack");
});

test("private mode: online, still answers only from the pack and never touches the network", async () => {
  let calls = 0;
  globalThis.fetch = async () => { calls++; throw new Error("private mode must not fetch"); };
  const hit = await E.answer("who wrote hamlet", { pack: PACK, privateMode: true });
  assert.equal(hit.kind, "pack");
  assert.equal((await E.answer("zqxv blorptastic flimflam", { pack: PACK, privateMode: true })).kind, "pack-miss");
  assert.equal((await E.answer("who wrote hamlet", { privateMode: true })).kind, "private-nopack");
  assert.equal((await E.answer("2 + 2", { privateMode: true })).kind, "math");
  assert.equal((await E.answer("bitcoin price", { pack: PACK, privateMode: true })).kind, "pack-miss", "market quotes need the network");
  assert.equal(calls, 0);
});

test("a capital answers offline and in private mode when the pack has none, and an unknown place is a miss", async () => {
  down();
  setOnline(false);
  for (const [q, body] of [["What is the capital of Mongolia?", "Ulaanbaatar."], ["capital of the U.S.", "Washington, D.C."], ["what is Peru's capital", "Lima."]]) {
    assert.equal((await E.answer(q)).body, body);
    assert.equal((await E.answer(q, { pack: PACK, privateMode: true })).body, body);
  }
  assert.match((await E.renderAnswer("capital of peru", { pack: PACK })).h, /Lima\./);
  assert.equal((await E.answer("capital of france", { pack: PACK })).kind, "pack", "the pack still answers first");
  assert.equal((await E.answer("capital of atlantis", { pack: PACK })).kind, "pack-miss");
  assert.equal((await E.answer("capital of constructor")).kind, "offline");
});

test("the Kotlin apps have the same capitals", () => {
  const table = (file, re) => fs.readFileSync(path.join(__dirname, "..", file), "utf8").match(re)[1].trim().split(/\s*[;\n]\s*/);
  const web = table("docs/engine.js", /const CAPITALS = new Map\(`([^`]*)`/);
  assert.ok(web.length > 190 && web.every((x) => /^[a-z. -]+=[^=]+$/.test(x)), "every row is place=capital");
  assert.deepEqual(table("kmp/shared/src/commonMain/kotlin/com/nulljosh/nimble/Capitals.kt", /private val table = """([^"]*)"""/), web);
});

// Title rule: a stray title word no longer passes ("Alexander the Great" for "the great gatsby"), except a word the
// question cannot name when the lead sentence says "is the largest". "(film)" does not count as a stray word.
const TITLES = {"builtAt": "2026-10-19", "entries": [{"t": "Alexander the Great", "d": "King of Macedon", "e": "Alexander III of Macedon, most commonly known as Alexander the Great, was a king of ancient Macedon. He was a great general.", "u": "https://en.wikipedia.org/wiki/Alexander_the_Great", "a": []}, {"t": "Pacific Ocean", "d": "Largest ocean", "e": "The Pacific Ocean is the largest and deepest of Earth's five oceanic divisions.", "u": "https://en.wikipedia.org/wiki/Pacific_Ocean", "a": []}, {"t": "Don (river)", "d": "River in Russia", "e": "The Don is the fifth-longest river in Europe. It flows into the Sea of Azov.", "u": "https://en.wikipedia.org/wiki/Don_(river)", "a": []}, {"t": "Jaws (film)", "d": "1975 film", "e": "Jaws is a 1975 American thriller film directed by Steven Spielberg.", "u": "https://en.wikipedia.org/wiki/Jaws_(film)", "a": []}]};
test("a title with a word the question did not ask for is not the answer", () => {
  assert.equal(E.packAnswer("who wrote the great gatsby", TITLES), null);
  assert.equal(E.packAnswer("longest river in europe", TITLES), null, "the fifth-longest is not the longest");
  assert.equal(E.packAnswer("largest ocean", TITLES)?.title, "Pacific Ocean");
  assert.equal(E.packAnswer("who directed jaws", TITLES)?.title, "Jaws (film)");
});

// SimpleQA and GSM8K: a date or number question is not answered by sentences without one, and a word problem never
// gets an article ("Number" for "Griffin had 24 fries...", "Month" for "what day, month and year...").
test("the pack does not answer word problems or date questions with the wrong kind of sentence", () => {
  const pack = { entries: [
    { t: "Number", d: "mathematical object", e: "A number is a mathematical object used to count. The most basic examples are the natural numbers: 1, 2, 3, 4, 5." },
    { t: "Month", d: "unit of time", e: "A month is a unit of time used with calendars. Synodic months are based on the Moon's orbital period." },
  ] };
  assert.equal(E.packAnswer("Griffin had 24 french fries, but Kyle took 5 of them. How many number of fries did Griffin have left", pack), null);
  assert.equal(E.packAnswer("what day, month, and year did dali's mother pass away", pack), null);
  assert.equal(E.packAnswer("what is a month", pack)?.title, "Month");
});
