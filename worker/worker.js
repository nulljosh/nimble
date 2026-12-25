// Nimble answer proxy. Runs Gemma + Qwen in parallel on Cloudflare Workers AI
// (no external API key needed) and synthesizes one answer.
// POST { "q": "who is the ceo of apple", "turns": [{"q": "...", "a": "..."}] } -> { "answer": "Tim Cook." } or { "answer": "UNKNOWN" }
// turns is optional: the last three exchanges, so "and in celsius?" has something to refer to.
const QWEN = "@cf/qwen/qwen3.8-27b";
const GEMMA = "@cf/google/gemma-4-26b-a4b-it";
const LLAMA = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";
// Groq's free tier, asked first when the GROQ_KEY secret is set: separate daily caps per model and no neurons.
// A model that errors or hits its cap (429) hands over to the next, then to Workers AI.
export const GROQ_MODELS = ["openai/gpt-oss-120b", "qwen/qwen3.8-27b", "openai/gpt-oss-20b"];
// gpt-oss reasons before it answers: low effort, reasoning dropped from the reply, room for both in max_tokens.
// "Tell me more" (more) asks for three sentences, so each model gets room for about three times the words.
const groqParams = (model, more) => (model.startsWith("qwen/") ? { reasoning_format: "hidden", max_tokens: more ? 240 : 80 } : { reasoning_effort: "low", include_reasoning: false, max_tokens: more ? 500 : 300 });
// House model: Qwen3 30B bills 4,625 neurons per M input tokens, Gemma 4 26B 9,091 (Workers AI pricing, Oct 2026).
// Input dominates here (grounding plus question), so Qwen is the one asked first and alone.
const SYSTEM =
  "Answer in one short factual sentence. No preamble, no markdown. Assume Earth and our own Sun unless the question names another world or star. " +
  // Round 4: "Planck's constant" got a definition and no number; "the 50th president" got "Donald Trump" (he is the 47th).
  "When the question names a constant, a quantity or an amount, give its value with its unit, not a definition. " +
  "If the question rests on something false (a 50th president when there have been 47, a second prize never won), say so instead of answering it. " +
  // The reference is always English Wikipedia, which pulls the answer to a French question into English.
  "Answer in the language the question is written in, even when the reference text is in another. " +
  "If you do not know, reply exactly UNKNOWN, in any language.";
// "Tell me more": three sentences, still prose, never a wall of text.
const SYSTEM_MORE = SYSTEM.replace("one short factual sentence", "three short factual sentences of plain prose, no lists");
// Model weights are frozen at their training cutoff, so "who is the current president"
// came back "Joe Biden". Ground every question in live Wikipedia intros plus today's date
// and tell the models the context beats their memory.
// ponytail: top-3 search intros, swap for a real search API if Wikipedia misses too often
// "who is the prime minister of canada" finds the list and history pages, which bury the holder; "current ..." finds the page that names them.
const whoTerm = (q) => (/^who (is|are) (?!(the )?(current|first|last|former|next|youngest|oldest)\b)/i.test(q.trim()) ? q.trim().replace(/^who (is|are) (the )?/i, "current ").replace(/\?$/, "") : q);
// "tallest mountain" finds the Solar System list and its Olympus Mons; a superlative landform means Earth unless the question names another world.
const earthTerm = (q) => (/\b(tallest|highest|biggest|largest|longest|deepest) (mountain|volcano|canyon|waterfall)\b/i.test(q) && !/\b(mars|venus|moon|lunar|solar system|jupiter|mercury|planet|titan|io)\b/i.test(q) ? `${q.trim().replace(/\?$/, "")} on Earth` : q);
export const searchTerm = (q) => earthTerm(whoTerm(q));
const ASK_WORDS = /\b(who|what|when|where|why|how|which|is|was|are|were|the|a|an|of|did|does|do|created|invented|made|founded|wrote|built|designed|discovered)\b/gi;
export const tinySubject = (q) => q.replace(/[?!.]/g, "").replace(ASK_WORDS, "").replace(/\s+/g, "").length <= 2;
// The search is about 420 ms but sometimes takes seconds. Past WIKI_HEDGE_MS a second copy of it goes out and the first
// good reply wins, so one slow request no longer holds the answer.
const WIKI_HEDGE_MS = 700;
function hedgedSearch(url) {
  return new Promise((done, fail) => {
    let open = 0;
    const send = () => {
      open++;
      fetch(url, { headers: { "user-agent": "NimbleAnswers/1.0 (https://nimble.jaybulb.com)" }, signal: AbortSignal.timeout(4000) }).then(
        (r) => {
          // A refused copy waits for the other one; the last reply goes through whatever it says.
          if (--open > 0 && !r.ok) return;
          clearTimeout(timer);
          done(r);
        },
        (e) => {
          if (--open > 0) return;
          clearTimeout(timer);
          fail(e);
        },
      );
    };
    const timer = setTimeout(send, WIKI_HEDGE_MS);
    send();
  });
}
export async function freshContext(q, attempt = 0) {
  try {
    const r = await hedgedSearch(
      "https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrlimit=3&prop=extracts|pageimages&exintro=1&explaintext=1&piprop=thumbnail&pithumbsize=320&format=json&formatversion=2&gsrsearch=" +
        encodeURIComponent(searchTerm(q)),
    );
    // A throttled or broken Wikipedia reply leaves the models on their stale memory ("Joe Biden"),
    // so one retry after a beat is worth more than a fast wrong answer. A search that finished and matched nothing
    // (a bare {"batchcomplete":true}) says the same thing twice, so it is not retried: 400 ms and a second search saved.
    const d = r.ok ? await r.json() : null;
    const pages = d?.query?.pages || [];
    const noMatch = d?.batchcomplete === true && !d.error && !d.warnings;
    if (!pages.length && !noMatch && attempt === 0) { await new Promise((ok) => setTimeout(ok, 400)); return freshContext(q, 1); }
    const sorted = [...pages].sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
    // Officeholder intros bury "The current prime minister is X" ten sentences deep, so keep
    // the lead plus any sentence naming who holds something now.
    // Dates are kept in two cases: the question asks when (or what year), so "when was the printing
    // press invented" gets its date sentence; or the sentence's year also appears in the lead, so it
    // is on the same subject. "since 1944" in an unrelated sentence of a France page stays out.
    const when = WHEN.test(q);
    // "first president of south africa": the intro's "The first president ... was Nelson Mandela" has no date, so
    // without this it was trimmed and the State President page (1961 to 1994) won.
    const ordinal = q.match(ORDINAL)?.[0];
    const trim = (t = "") => {
      const sents = t.split(/(?<=[.!?])\s+/);
      const lead = sents.slice(0, 4);
      const leadYears = new Set(lead.join(" ").match(YEAR_G) || []);
      const keep = (x) => {
        if (ordinal && new RegExp(`\\b${ordinal}\\b`, "i").test(x)) return true;
        if (/\b(current|incumbent)\b|\bsince\b[\s\S]*\b(president|minister|premier|ceo|governor|mayor|secretary|chancellor|king|queen|head)\b/i.test(x)) return true;
        if (!DATE.test(x)) return false;
        return when || (x.match(YEAR_G) || []).some((y) => leadYears.has(y));
      };
      return [...lead, ...sents.slice(4).filter(keep)].join(" ");
    };
    return { text: pages.map((p) => `${p.title}: ${trim(p.extract)}`.slice(0, 1000)).join("\n\n").slice(0, 2800), pages: sorted };
  } catch {
    return { text: "", pages: [] };
  }
}

// A photo rides on an AI answer only when it is the picture of an entity the ANSWER names (the same rule as
// docs/engine.js answerEntities and photoFromEntity). Words in the question never pick a photo. The entity's own
// page must contain the entity. Wikipedia's lead image is sometimes a logo or flag: skipped.
const NOT_A_PHOTO = /\.svg(\.png)?(\?|$)|logo|flag|icon|coat[_ ]of[_ ]arms|seal|map|commons-/i;
const PHOTO_EXT = /\.(png|jpe?g|webp)(\?|$)/i;
const ENTITY_RUN = /\b\p{Lu}[\p{L}'’-]+(?:\s+(?:(?:da|de|del|della|der|di|du|la|le|van|von|of|the)\s+)?\p{Lu}[\p{L}'’-]+){0,3}/gu;
const SENTENCE_WORDS = new Set("The A An It This That In On At As Its He She They There Yes No I Of For And But If When Where Who What From With By To Is Was These Those We You January February March April May June July August September October November December Monday Tuesday Wednesday Thursday Friday Saturday Sunday".split(" "));
const keyWordsW = (s) => (s.toLowerCase().match(/[a-z]{4,}/g) || []).filter((w) => !GLUE.has(w));
// The entities the answer names, photo order. A name after a preposition is never the subject
// ("the largest planet in the Solar System is Jupiter" gives Jupiter, and the Solar System is dropped). The question's own words count only when
// the answer names nothing else.
const PREP_W = new Set(["of", "in", "from", "at", "on", "near", "into", "across", "between", "among", "within"]);
function answerEntities(q, answer) {
  const ql = q.toLowerCase(), text = String(answer), out = [];
  for (const m of text.matchAll(ENTITY_RUN)) {
    const words = m[0].split(/\s+/);
    while (words.length && SENTENCE_WORDS.has(words[0])) words.shift();
    const name = words.join(" ");
    if (!name || out.some((e) => e.name === name)) continue;
    const before = text.slice(0, m.index).replace(/\b(the|a|an|its|his|her|their|our)\s+$/i, "").match(/(\S+)\s*$/);
    out.push({ name, echo: ql.includes(name.toLowerCase()), prep: !!before && PREP_W.has(before[1].toLowerCase()) });
  }
  const pool = out.some((e) => !e.echo) ? out.filter((e) => !e.echo) : out;
  return pool.filter((e) => !e.prep).slice(0, 3).map(({ name, echo }) => ({ name, echo }));
}
// The entity's own Wikipedia summary, or null (missing, disambiguation, or a failed request).
async function wikiSummary(name) {
  try {
    const r = await fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(name)}`,
      { headers: { "user-agent": "nimble-answers/1.0 (trommatic.workers.dev)" }, signal: AbortSignal.timeout(4000) });
    const s = r.ok ? await r.json() : null;
    return s && s.title && s.type !== "disambiguation" ? s : null;
  } catch {
    return null;
  }
}
// The summary gives the photo for this entity: a real https picture, the page contains the entity, and an echoed
// entity also shares a content word with the answer (its own words do not count).
function photoFromEntity(s, entity, answerWords) {
  const src = s?.thumbnail?.source;
  if (!src || !s.extract || !/^https:\/\//.test(src) || NOT_A_PHOTO.test(src) || !PHOTO_EXT.test(src)) return false;
  const have = s.extract.toLowerCase();
  if (!entity.name.toLowerCase().split(/\s+/).every((w) => have.includes(w))) return false;
  if (!entity.echo) return true;
  const own = new Set(keyWordsW(entity.name)), lead = new Set(keyWordsW(s.extract));
  return [...answerWords].some((w) => !own.has(w) && lead.has(w));
}
// The photo for an AI answer, with the Wikipedia page it came from (its title is the credit). No entity, no photo.
async function photoFor(q, answer, pages = []) {
  const ents = answerEntities(q, answer);
  if (!ents.length) return null;
  const answerWords = new Set(keyWordsW(answer));
  // A grounding page titled with the entity's own name already holds its lead paragraph and thumbnail (the same
  // PageImages picture the summary gives), so it skips the summary fetch: 30 to 300 ms after every answer.
  const own = (name) => pages.find((p) => String(p.title).toLowerCase() === name.toLowerCase());
  const sums = await Promise.all(ents.map((e) => {
    const p = own(e.name);
    return p ? { title: p.title, extract: String(p.extract || "").split("\n")[0], thumbnail: p.thumbnail } : wikiSummary(e.name);
  }));
  const i = ents.findIndex((e, k) => photoFromEntity(sums[k], e, answerWords));
  if (i < 0) return null;
  const t = sums[i].thumbnail;
  return { image: { url: t.source, width: t.width ?? null, height: t.height ?? null }, page: sums[i] };
}
// The Wikipedia page a sentence is credited to: the photo's page, else the first grounding page.
// Title and URL use the same format as the refs, so clients can match them.
function topicOf(photoPage, refs) {
  const title = photoPage?.title || refs[0]?.title;
  if (!title) return null;
  return { topic: title, topicUrl: encodeURI(`https://en.wikipedia.org/wiki/${title.replace(/ /g, "_")}`) };
}
// The Wikipedia pages behind an AI answer, up to three, each with the same word-overlap test as the
// photo. The client lists one of them as a second source next to DDG. URLs match DDG's format
// (underscores, the article's own title) so the client can dedupe them.
export function groundingRefs(answer, pages, q = "") {
  const keys = (s) => (s.toLowerCase().match(/[a-z]{4,}/g) || []).filter((w) => !GLUE.has(w));
  const want = [...new Set(keys(answer))];
  if (!want.length) return [];
  // The words the answer adds to the question carry the answer ("Paris"); a page that only repeats the question
  // ("Capital punishment in France") must not pass on echoed words alone.
  const asked = new Set(keys(q));
  const added = want.filter((w) => !asked.has(w));
  return pages
    .filter((p) => p.title && p.extract && !/^list of /i.test(p.title))
    .filter((p) => {
      const have = new Set(keys(p.extract));
      if (added.length && added.filter((w) => have.has(w)).length < Math.ceil(added.length * 0.6)) return false;
      return want.filter((w) => have.has(w)).length >= Math.ceil(want.length * 0.6);
    })
    .slice(0, 3)
    .map((p) => ({ title: p.title, url: encodeURI(`https://en.wikipedia.org/wiki/${p.title.replace(/ /g, "_")}`), extract: p.extract }));
}
// A date or figure comes only from the reference: "since 1944" from an unrelated page is how the France answer went wrong.
// "How many hours of sleep do adults need" came back UNKNOWN: the Sleep intro has no hours. The rule guards
// changing facts (dates, office holders, counts); settled ones (constants, guidelines) may come from memory.
const GROUNDED = "Do not add a date or figure the reference lacks when it is about a person, an event or anything that changes over time; a settled fact, like a physical constant or a standard health guideline, you may answer from what you know. If the reference is about a different thing than the question means (a film or a country when asked about a famous book), ignore it and answer the best-known meaning from what you know.";
// Question shapes that ask for a date, and the date tokens a reference sentence can carry.
const WHEN = /\b(when|what year|which year|what date|what century|how old)\b/i;
const DATE = /\b(1\d{3}|20\d{2})s?\b|\b(January|February|March|April|May|June|July|August|September|October|November|December)\b/;
const YEAR_G = /\b(1\d{3}|20\d{2})s?\b/g;
const GLUE = new Set("that this with from which were have they their also been into about after there these those when where while would could should will".split(" "));

// Models write math in LaTeX ("\(\frac{\sqrt{2}}{2}\)"); the apps show plain text, so it becomes "√2/2".
const TEX = { sin: "sin", cos: "cos", tan: "tan", log: "log", ln: "ln", cdot: "·", times: "×", pm: "±", alpha: "α", beta: "β", gamma: "γ", theta: "θ", pi: "π", le: "≤", leq: "≤", ge: "≥", geq: "≥", neq: "≠", ne: "≠", approx: "≈", infty: "∞", circ: "°", degree: "°" };
const unwrap = (s) => /[+\-*/=\s]/.test(s.trim()) ? "(" + s.trim() + ")" : s.trim();
export function delatex(text) {
  if (!/\\[a-z(\[]/i.test(text)) return text;
  let t = text.replace(/\\[()[\]]/g, "").replace(/\\(?:displaystyle|left|right|,|;|!)\s*/g, "").replace(/\\(?:text|mathrm)\{([^{}]*)\}/g, "$1");
  for (let i = 0; i < 3; i++) t = t.replace(/\\sqrt\{([^{}]*)\}/g, (_, x) => "√" + unwrap(x)).replace(/\\[dt]?frac\{([^{}]*)\}\{([^{}]*)\}/g, (_, a, b) => unwrap(a) + "/" + unwrap(b));
  t = t.replace(/\^\{?2\}?/g, "²").replace(/\^\{?3\}?/g, "³").replace(/\^\{([^{}]*)\}/g, "^$1")
    .replace(/\\([a-z]+)/gi, (w, n) => (n in TEX ? (/^[a-z]+$/.test(TEX[n]) ? " " + TEX[n] + " " : TEX[n]) : w)).replace(/[{}]/g, "");
  return t.replace(/ +([,.)²³])/g, "$1").replace(/([(/^]) +/g, "$1").replace(/ {2,}/g, " ").trim();
}

// Follow-up context from the client: at most 3 {q, a} string pairs, each side cut to 300 chars.
// Anything else is dropped. Never logged.
// The last AI call failure (a thrown error, not a model's UNKNOWN), kept in module memory for debugging.
// A request reports its own failure as aiError, so concurrent requests never share one.
let lastAiError = "";
function aiErrorText(e) {
  return String(e?.message ?? e ?? "unknown error").replace(/\s+/g, " ").slice(0, 200);
}

function cleanTurns(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((t) => t && typeof t.q === "string" && typeof t.a === "string" && t.q.trim() && t.a.trim())
    .slice(-3)
    .map((t) => ({ q: t.q.slice(0, 300), a: t.a.slice(0, 300) }));
}

// ---- Neuron guard, answer cache, /stats ------------------------------------------------------
// Free Workers AI is 10,000 neurons a day, resetting 00:00 UTC. Per call we assume ~1,700 input tokens
// (grounding plus question) and up to 80 output tokens: about 10 neurons on Qwen. NEURONS_PER_CALL is a
// deliberate 6x overestimate so the guard trips early, never late. Calibrate it from the dashboard later.
export const NEURONS_PER_CALL = 60;
export const BUDGET_NEURONS = 8500;
const BUDGET_NOTE = "AiError: daily free AI budget nearly used";
// "inflation rate in canada", "bank of canada rate": no reference carries this month's number, so it comes from the
// Bank of Canada's keyless Valet API. Null when the question is something else or Valet fails.
const CANADA_FIGURES = [
  { ask: /\b(inflation|cpi)\b/i, series: "STATIC_TOTALCPICHANGE",
    say: (v, d) => `Canada's inflation rate was ${v}% in ${fmtDay(d, false)} (CPI, year over year).` },
  { ask: /\b(policy|overnight|interest|bank of canada)\s+rate\b/i, series: "V39079",
    say: (v, d) => `The Bank of Canada's policy rate is ${v}% (target for the overnight rate, as of ${fmtDay(d, true)}).` },
];
const fmtDay = (d, day) => new Date(`${d}T00:00:00Z`).toLocaleString("en-US", { ...(day && { day: "numeric" }), month: "long", year: "numeric", timeZone: "UTC" });
export async function canadaFigure(q) {
  const f = /\bcanad/i.test(q) && CANADA_FIGURES.find((f) => f.ask.test(q));
  if (!f) return null;
  try {
    const r = await fetch(`https://www.bankofcanada.ca/valet/observations/${f.series}/json?recent=1`, { signal: AbortSignal.timeout(4000) });
    const o = (await r.json())?.observations?.at(-1);
    const v = o?.[f.series]?.v;
    return v && o.d ? f.say(v, o.d) : null;
  } catch {
    return null;
  }
}
// "minimum wage in bc": the rate in force today from the Government of Canada's open data table, no model.
// Rows are jurisdiction,effective_date,$wage,note. The table has slips (BC's 2025 rate is dated 2026-06-01 beside
// the real 2026 one), so on a tied date the later row wins. A bare "canada" means the federal rate.
const MIN_WAGE_CSV = "https://open.canada.ca/data/dataset/390ee890-59bb-4f34-a37c-9732781ef8a0/resource/2ddfbfd4-8347-467d-b6d5-797c5421f4fb/download/wages_general-2.csv";
// Short forms ("bc", "on") count only as "in bc" or at the start: "minimum wage on sundays" is not Ontario.
const PLACES = [
  ["British Columbia", "british columbia", "b\\.?c"], ["Alberta", "alberta", "ab"], ["Saskatchewan", "saskatchewan", "sk"],
  ["Manitoba", "manitoba", "mb"], ["Ontario", "ontario", "on"], ["Quebec", "qu[eé]bec", "qc"],
  ["New Brunswick", "new brunswick", "nb"], ["Nova Scotia", "nova scotia", "ns"], ["Prince Edward Island", "prince edward island", "pei"],
  ["Newfoundland and Labrador", "newfoundland|labrador", "nl"], ["Yukon", "yukon", "yt"], ["Northwest Territories", "northwest territories", "nwt"],
  ["Nunavut", "nunavut", "nu"], ["Federal", "federal|canada", "fed"],
].map(([name, long, short]) => [name, new RegExp(`\\b(${long})\\b|(^|\\b(in|for)\\s)(${short})\\b`)]);
export async function minimumWage(q, today = new Date().toISOString().slice(0, 10)) {
  const s = q.toLowerCase().trim();
  if (!/\bminimum wage\b/.test(s)) return null;
  const place = PLACES.find(([, re]) => re.test(s))?.[0];
  if (!place) return null;
  try {
    const text = await (await fetch(MIN_WAGE_CSV, { signal: AbortSignal.timeout(4000), cf: { cacheTtl: 86400 } })).text();
    let best = null;
    for (const line of text.split(/\r?\n/)) {
      const m = /^([^,]+),(\d{4}-\d{2}-\d{2}),\$?([\d.]+)/.exec(line.replace(/^\uFEFF/, ""));
      if (m && m[1] === place && m[2] <= today && (!best || m[2] >= best.date)) best = { date: m[2], wage: m[3] };
    }
    if (!best) return null;
    const since = new Date(best.date + "T12:00:00Z").toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
    const who = place === "Federal" ? "The federal minimum wage in Canada" : `${place}'s minimum wage`;
    return `${who} is $${Number(best.wage).toFixed(2)} an hour, since ${since}.`;
  } catch {
    return null;
  }
}
// "paris vs london population": both numbers from Wikidata (P1082), no model. Each name is Wikidata's top search hit,
// so a bare "new york" can land on the state. No "and": "bosnia and herzegovina" is one country.
// ponytail: top hit only; add a "city" hint or a type check (P31) if wrong-entity picks show up in reports.
const WD = () => ({ headers: { "user-agent": "NimbleAnswers/1.0 (https://nimble.jaybulb.com)" }, signal: AbortSignal.timeout(4000) });
const COMPARE = [
  /^(?:what(?:'s|’s| is) the )?population (?:of )?(.+?)\s+(?:vs\.?|versus|compared (?:to|with))\s+(.+?)\??$/i,
  /^(.+?)\s+(?:vs\.?|versus)\s+(.+?)\s+population\??$/i,
];
const bigNumber = (n) => n >= 1e9 ? `${+(n / 1e9).toFixed(2)} billion` : n >= 1e6 ? `${+(n / 1e6).toFixed(1)} million` : n.toLocaleString("en-US");
async function population(name) {
  const s = await (await fetch(`https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${encodeURIComponent(name)}&language=en&type=item&limit=1&format=json`, WD())).json();
  const hit = s?.search?.[0];
  if (!hit) return null;
  const c = (await (await fetch(`https://www.wikidata.org/w/api.php?action=wbgetclaims&entity=${hit.id}&property=P1082&format=json`, WD())).json())?.claims?.P1082 || [];
  const year = (x) => x.qualifiers?.P585?.[0]?.datavalue?.value?.time?.slice(1, 5) || "";
  // The latest year wins (Canada's preferred claim is the 2021 census, 37 million; 2023 says 40); preferred breaks a tie.
  const best = c.filter((x) => x.rank !== "deprecated")
    .sort((a, b) => year(b).localeCompare(year(a)) || (b.rank === "preferred") - (a.rank === "preferred"))[0];
  const n = Number(best?.mainsnak?.datavalue?.value?.amount);
  return Number.isFinite(n) && n > 0 ? { label: hit.label, n, year: year(best) } : null;
}
export async function comparePopulation(q) {
  const m = COMPARE.map((re) => re.exec(q.trim())).find(Boolean);
  if (!m) return null;
  try {
    const [a, b] = await Promise.all([population(m[1]), population(m[2])]);
    if (!a || !b) return null;
    // The sentence is for readers and speech; rows let a client lay the two out side by side.
    const rows = [a, b].map((p) => ({ label: p.label, value: `${bigNumber(p.n)}${p.year ? ` (${p.year})` : ""}` }));
    return { answer: rows.map((r) => `${r.label}: ${r.value}.`).join(" "), rows };
  } catch {
    return null;
  }
}
export const TTL_CACHE = 6 * 3600; // seconds
export const TTL_TIMELY = 3600; // time-sensitive answers go stale fast
const TIMELY = /\b(current|latest|today|price|score|now)\b|\bwho is the\b/i;
export const isTimeSensitive = (q) => TIMELY.test(q);
// A settled fact ("capital of france", "who wrote hamlet") is kept three days; a question about anything that can
// change between visits (an office, a population, a score, the weather, a release) keeps six hours, and a live one an
// hour. Six hours put the hit rate at about 36% (2026-11-15). A "This is wrong" report evicts the answer at once, so a
// wrong one does not ride the long TTL.
export const TTL_STABLE = 3 * 86400;
const CHANGING = /\b(time|tonight|tomorrow|yesterday|weekend|this (week|month|year|season)|next|last (week|month|year|night)|upcoming|recent(ly)?|newest|live|trending|weather|forecast|temperature|rain|snow|stocks?|shares?|bitcoin|crypto|market|election|polls?|won|wins?|winner|champions?|ceo|president|prime minister|premier|chancellor|leader|mayor|governor|king|queen|pope|population|age|old|rank(ing)?|record|richest|net worth|salary|released?|season|playoffs|standings|odds|schedule|open|closed|hours)\b|\bwhat day\b|\bhow many (people|users|subscribers|followers)\b/i;
// CHANGING reads English only, so a question with any other letter ("谁是美国总统", "qui est le président") may be about
// a changing fact and keeps six hours.
const NOT_ENGLISH = /[^\P{L}A-Za-z]/u;
export const ttlFor = (q) => (isTimeSensitive(q) ? TTL_TIMELY : CHANGING.test(q) || NOT_ENGLISH.test(q) ? TTL_CACHE : TTL_STABLE);
// Question shapes where two models clashing is worth a second call (see the flow below).
// "Who was the first president of South Africa" came back "F.W. de Klerk" from one model: firsts and lasts are where a
// lone model guesses, so they get the second opinion (and the Sources disagree card when the two clash).
const ORDINAL = /\b(first|last|earliest|original|founding)\b/i;
export const needsSecondModel = (q) => isTimeSensitive(q) || WHEN.test(q) || /\d/.test(q) || ORDINAL.test(q);
// The cache key only: "What's the capital of France?" and "what is the capital of france" are one answer.
// Case, spacing, curly quotes, a trailing ?/!/. and the short forms of what/who/where/when/how fold together.
export const normalizeQuestion = (q) => String(q).trim().toLowerCase()
  .replace(/[\u2018\u2019]/g, "'")
  .replace(/\b(what|who|where|when|how)(?:'s|s)\b/g, "$1 is")
  .replace(/\s+/g, " ")
  // A polite opening before a question word asks the same thing: "can you tell me who wrote hamlet" is "who wrote hamlet".
  .replace(/^(?:please )?(?:(?:(?:can|could) you (?:please )?)?tell me|do you know) (?=(?:what|who|where|when|why|how|which)\b)/, "")
  // A leading "what is the" adds nothing to the answer: "what is the capital of france" is "capital of france".
  .replace(/^what (?:is|are) (?:the |a |an )?(?=\S)/, "")
  .replace(/[\s?!.]+$/, "");
// Bump PROMPT_V when the prompt changes: answers written under the old prompt must not outlive it in the cache.
const PROMPT_V = 5;
export const cacheUrl = (origin, q) => `${origin}/__nimble/answer?v=${PROMPT_V}&q=${encodeURIComponent(normalizeQuestion(q))}`;
const statsUrl = (origin, day) => `${origin}/__nimble/stats/${day}`;
const dayKey = (d = new Date()) => d.toISOString().slice(0, 10);
export const estNeurons = (aiCalls) => aiCalls * NEURONS_PER_CALL;
export const overBudget = (c) => estNeurons(c.aiCalls) > BUDGET_NEURONS;
// The Cache API is per data center (it survives a deploy: a cached answer outlives the fix that changes it, until
// its TTL ends), so every cached answer here is best effort: a colo only sees its own traffic. A global count needs a KV namespace (see wrangler.jsonc).
const store = () => globalThis.caches?.default ?? null;
const fresh = (day = "") => ({ day, aiCalls: 0, cacheHits: 0, misses: 0, groqCalls: 0, groqRefused: 0 });
let mem = fresh();
// Groq models at their daily cap, until their retry-after runs out: skipped without a call, so a capped model stops
// costing every question a refused round trip. ponytail: per isolate; each isolate learns from its own first refusal.
export const groqCooldown = new Map();
export function _resetForTests() {
  mem = fresh();
  memAt = 0;
}
async function cacheGet(key) {
  try {
    const hit = await store()?.match(new Request(key));
    return hit ? await hit.text() : null;
  } catch {
    return null;
  }
}
async function cachePut(key, body, ttl) {
  try {
    await store()?.put(new Request(key), new Response(JSON.stringify(body), { headers: { "content-type": "application/json", "cache-control": `max-age=${ttl}` } }));
  } catch {
    // best effort: a failed put only costs a repeat AI call
  }
}
// Today's counts: this isolate's numbers, raised to whatever the Cache API holds for today.
// With the COUNTS Durable Object bound, one global instance holds the day's numbers (max-merged, so a
// racing isolate can lose a few counts but never move them backwards); without it, the Cache API is the store.
const FIELDS = ["aiCalls", "cacheHits", "misses", "groqCalls", "groqRefused"];
export class NimbleCounts {
  constructor(state) {
    this.state = state;
  }
  async fetch(req) {
    // The last exam score, posted by CI: {score, total, at}.
    if (new URL(req.url).pathname === "/exam") {
      if (req.method === "POST") await this.state.storage.put("exam", await req.json());
      return json((await this.state.storage.get("exam")) || null);
    }
    // "This is wrong" reports: the last 200, question and answer text only, newest last.
    if (new URL(req.url).pathname === "/report") {
      const list = (await this.state.storage.get("reports")) || [];
      if (req.method === "POST") {
        list.push(await req.json());
        if (list.length > 200) list.shift();
        await this.state.storage.put("reports", list);
      }
      return json(list);
    }
    // Self-serve API keys, one entry each: the key's hash and the day it was made, never the key itself.
    if (new URL(req.url).pathname.startsWith("/key/")) {
      const id = new URL(req.url).pathname.slice(1);
      if (req.method === "POST") await this.state.storage.put(id, dayKey());
      const known = !!(await this.state.storage.get(id));
      if (req.method === "DELETE") await this.state.storage.delete(id);
      return json({ known });
    }
    // Accounts, one entry each: a hash of the stretched password, the day it was made and up to ten sign-ins (hashes too).
    if (new URL(req.url).pathname === "/account") {
      const { op, name, pass, session } = await req.json();
      const id = `account/${name}`, now = Date.now();
      let a = await this.state.storage.get(id);
      if (op === "register") {
        if (a) return json({ ok: false });
        a = { pass, made: dayKey(), sessions: [] };
      } else if (!a || (op === "login" ? a.pass !== pass : !a.sessions.some((s) => s.id === session && s.until > now))) {
        return json({ ok: false });
      }
      if (op === "delete") await this.state.storage.delete(id);
      if (op === "delete" || op === "me") return json({ ok: true, made: a.made });
      const sessions = a.sessions.filter((s) => s.until > now && s.id !== session);
      if (op !== "logout") sessions.push({ id: session, until: now + 30 * 86400_000 });
      await this.state.storage.put(id, { ...a, sessions: sessions.slice(-10) });
      return json({ ok: true });
    }
    let s = (await this.state.storage.get("c")) || fresh();
    if (req.method === "POST") {
      const inc = await req.json();
      if (inc.day !== s.day) s = s.day > inc.day ? s : fresh(inc.day);
      if (inc.day === s.day) for (const k of FIELDS) s[k] = Math.max(s[k], Number(inc[k]) || 0);
      // One latency sample per answered request, the last 50 per source: enough for a p95 that moves.
      if (inc.day === s.day && inc.sample?.source && Number.isFinite(inc.sample.ms)) {
        const ring = ((s.lat ??= {})[inc.sample.source] ??= []);
        ring.push(inc.sample.ms);
        if (ring.length > 50) ring.shift();
      }
      await this.state.storage.put("c", s);
    }
    return json(s);
  }
}
const globalCounts = (env, init) => {
  try {
    return env?.COUNTS?.get(env.COUNTS.idFromName("global")).fetch("https://counts/", init).then((r) => r.json());
  } catch {
    return null;
  }
};
// The isolate's counts are reused for 30 s: the budget guard is an estimate anyway, and a Durable Object round trip
// per question cost latency and DO requests. /stats always reads through (force).
let memAt = 0;
async function loadCounts(origin, env, force = false) {
  const day = dayKey();
  if (mem.day !== day) { mem = fresh(day); memAt = 0; }
  if (!force && Date.now() - memAt < 30_000) return mem;
  memAt = Date.now();
  const [g, text] = await Promise.all([globalCounts(env)?.catch(() => null), cacheGet(statsUrl(origin, day))]);
  if (g?.day === day) {
    for (const k of FIELDS) mem[k] = Math.max(mem[k], Number(g[k]) || 0);
    mem.lat = g.lat || {};
  }
  try {
    const s = JSON.parse(text || "{}");
    for (const k of FIELDS) mem[k] = Math.max(mem[k], Number(s[k]) || 0);
  } catch {
    // unreadable counter: keep the isolate's own numbers
  }
  return mem;
}
async function saveCounts(origin, c, env) {
  await globalCounts(env, { method: "POST", body: JSON.stringify(c) })?.catch(() => null);
  delete c.sample; // sent once
  await cachePut(statsUrl(origin, c.day), Object.fromEntries(FIELDS.map((k) => [k, c[k]])), 2 * 86400);
}
async function statsReply(origin, env) {
  const c = await loadCounts(origin, env, true);
  // groqCalls counts every request sent to Groq, groqRefused the ones it turned away (cap or error): the capacity gauge.
  const pct = (v, p) => [...v].sort((a, b) => a - b)[Math.max(0, Math.ceil(p * v.length) - 1)];
  // latency: per answering source, from the global counter's last 50 samples; empty without the Durable Object.
  const latency = Object.fromEntries(Object.entries(c.lat || {}).map(([k, v]) => [k, { n: v.length, p50: pct(v, 0.5), p95: pct(v, 0.95) }]));
  const box = env?.COUNTS?.get(env.COUNTS.idFromName("global"));
  const exam = box ? await box.fetch("https://counts/exam").then((r) => r.json()).catch(() => null) : null;
  // hitRate: answers served from the cache over every answer request that got as far as the AI path (#78 wants > 0.5).
  const asked = c.cacheHits + c.misses;
  return json({ day: c.day, aiCalls: c.aiCalls, cacheHits: c.cacheHits, misses: c.misses, hitRate: asked ? Math.round((c.cacheHits / asked) * 100) / 100 : null, estNeurons: estNeurons(c.aiCalls), groqCalls: c.groqCalls, groqRefused: c.groqRefused, latency, exam });
}

// Any throw becomes a JSON UNKNOWN with CORS headers, so the apps fall through to their next source instead of
// seeing Cloudflare's error page as a network failure.
export default {
  async fetch(req, env, ctx) {
    try {
      return await handle(req, env, ctx);
    } catch (e) {
      console.error("unhandled:", e?.stack || e);
      return json({ answer: "UNKNOWN", error: "internal" }, 500);
    }
  },
};

async function handle(req, env, ctx) {
  // Bookkeeping (the day's counts, the answer cache) finishes after the response is sent, off the user's wait.
  // Without a ctx (the tests) it is awaited as before.
  const later = (p) => (ctx?.waitUntil ? (ctx.waitUntil(Promise.resolve(p).catch(() => {})), undefined) : p);
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
    const url = new URL(req.url);
    // Browsers can't call DuckDuckGo's JSON API directly (no CORS), so the web
    // app fetches it through here. Native apps still hit DDG themselves.
    const isDDG = req.method === "GET" && url.searchParams.has("ddg");
    const isSite = req.method === "GET" && url.searchParams.has("site");
    const isNews = req.method === "GET" && url.searchParams.has("news");
    const isQuote = req.method === "GET" && url.searchParams.has("quote");
    const isStats = req.method === "GET" && url.pathname === "/stats";
    if (isStats) return statsReply(url.origin, env);
    // A question is 500 characters and three short turns: anything over 16 KB is not one, and is refused unread.
    if (req.method === "POST" && Number(req.headers.get("content-length") || 0) > 16384) return json({ error: "too large" }, 413);
    if (url.pathname === "/report") return report(req, url, env);
    if (url.pathname === "/exam") return examScore(req, url, env);
    if (url.pathname === "/keys") return selfServeKeys(req, env);
    if (url.pathname.startsWith("/account")) return account(req, url, env);
    if (req.method !== "POST" && !isDDG && !isSite && !isNews && !isQuote) return new Response("POST only", { status: 405, headers: CORS });
    // The free lookups (DDG, site, news, quote) cost no AI but each one is a request against the Worker's daily cap and
    // an outbound fetch, so an IP gets 60 a minute (API_LIMITER's bucket, keyed apart from API keys). A page load uses two.
    if (req.method === "GET" && env.API_LIMITER) {
      const { success } = await env.API_LIMITER.limit({ key: "get:" + (req.headers.get("cf-connecting-ip") || "unknown") });
      if (!success) return json({ error: "rate limited" }, 429);
    }

    if (isDDG) {
      const ddgQ = url.searchParams.get("ddg").slice(0, 500);
      const r = await fetch(`https://api.duckduckgo.com/?q=${encodeURIComponent(ddgQ)}&format=json&no_html=1&skip_disambig=1`, { signal: AbortSignal.timeout(5000) });
      return new Response(await r.text(), { status: r.status, headers: { "content-type": "application/json", ...CORS } });
    }

    // "What's primitive.dev?" is about the site, so read its own title and description.
    // Browsers can't fetch other origins, hence here. Hostname is validated to a plain public
    // domain before fetching. Free like DDG, so it stays outside the rate limit.
    if (isSite) {
      const host = url.searchParams.get("site").toLowerCase();
      if (!/^(?:[a-z0-9-]{1,63}\.)+[a-z]{2,24}$/.test(host)) return json({ error: "bad host" }, 400);
      try {
        const r = await fetch(`https://${host}/`, { headers: { "user-agent": "nimble-answers/1.0 (trommatic.workers.dev)" }, signal: AbortSignal.timeout(5000) });
        const html = (await r.text()).slice(0, 200000);
        const meta = (re) => html.match(re)?.[1]?.replace(/\s+/g, " ").trim().replace(/&(#x?[0-9a-f]+|amp|quot|apos|nbsp|lt|gt);/gi, decodeEntity) || "";
        const description =
          meta(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i) ||
          meta(/<meta[^>]+content=["']([^"']*)["'][^>]+name=["']description["']/i) ||
          meta(/<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']*)["']/i) ||
          meta(/<meta[^>]+content=["']([^"']*)["'][^>]+property=["']og:description["']/i);
        // Scrape past the meta tags: many landing pages leave the description empty or generic,
        // so also return the first headline and the first real paragraph of body text.
        const strip = (h) => h.replace(/<(script|style|nav|header|footer)[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().replace(/&(#x?[0-9a-f]+|amp|quot|apos|nbsp|lt|gt);/gi, decodeEntity);
        const h1 = strip(html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)?.[1] || "").slice(0, 200);
        const text = [...html.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi)].map((m) => strip(m[1])).find((t) => t.length > 60)?.slice(0, 400) || "";
        // js: the page ships scripts, so an empty body means it renders client-side.
        const js = /<script[\s>]/i.test(html);
        const favicon = `https://www.google.com/s2/favicons?domain=${host}&sz=64`;
        // The page's own share image, when it names one. Https only, resolved against the host.
        const ogImage = meta(/<meta[^>]+property=["']og:image(?::secure_url)?["'][^>]+content=["']([^"']*)["']/i) ||
          meta(/<meta[^>]+content=["']([^"']*)["'][^>]+property=["']og:image(?::secure_url)?["']/i);
        const image = safeImage(ogImage, `https://${host}/`);
        return json({ host, title: meta(/<title[^>]*>([^<]*)<\/title>/i), siteName: meta(/<meta[^>]+property=["']og:site_name["'][^>]+content=["']([^"']*)["']/i), description, h1, text, js, favicon, image });
      } catch {
        return json({ host, title: "", description: "" });
      }
    }

    // A stock quote for every app (web, Swift, Kotlin): Stooq put a bot wall in front of its CSV in Oct 2026.
    // Free like DDG, so outside the rate limit; cached a minute so a burst of askers is one Yahoo call.
    if (isQuote) {
      const term = url.searchParams.get("quote").trim().toLowerCase().slice(0, 40);
      const qKey = `${url.origin}/__nimble/quote?t=${encodeURIComponent(term)}`;
      const cached = await cacheGet(qKey);
      if (cached) return new Response(cached, { headers: { "content-type": "application/json", ...CORS } });
      const out = await stockQuote(term);
      if (!out.error) await cachePut(qKey, out, 60);
      return json(out, 200);
    }

    // "news" and "what's happening in <place>": the top three headlines from keyless RSS.
    // Free like DDG and site, so it sits outside the rate limit. Feed text is untrusted, so only
    // http(s) links survive and every string is stripped of tags and entities.
    if (isNews) {
      const place = url.searchParams.get("news").trim().slice(0, 80);
      return json({ items: await news(place) }, 200);
    }

    // Public endpoint, and every AI request bills Workers AI. Throttle per client IP.
    // DDG proxying above is free and stays outside the limit: a page load used to spend
    // two of the 20/min on itself and a few reloads knocked the whole engine offline.
    // A key from API_KEYS (comma-separated secret, issued by hand) gets its own 60/min bucket instead of the IP's 20.
    // A free key from /keys gets the same 60, and all free keys on one IP share 60, so making more keys buys nothing.
    const key = sentKey(req);
    const ip = req.headers.get("cf-connecting-ip") || "unknown";
    if (key && !(env.API_KEYS || "").split(",").map((k) => k.trim()).includes(key)) {
      if (!FREE_KEY.test(key)) return json({ error: "bad key" }, 401);
      const { success } = await (env.API_LIMITER || env.RATE_LIMITER).limit({ key: "free:" + ip });
      if (!success) return json({ error: "rate limited" }, 429);
      if (!(await keyStore(env, key))?.known) return json({ error: "bad key" }, 401);
    }
    const limiter = key && env.API_LIMITER ? env.API_LIMITER : env.RATE_LIMITER;
    const { success } = await limiter.limit({ key: key || ip });
    if (!success) return json({ error: "rate limited" }, 429);

    let q, turns, more;
    try {
      const body = await req.json();
      q = body.q;
      more = body.more === true;
      turns = cleanTurns(body.turns);
    } catch {
      return json({ error: "bad json" }, 400);
    }
    if (typeof q !== "string" || !q.trim()) return json({ error: "empty q" }, 400);
    if (q.length > 500) return json({ error: "too long" }, 400);
    const t0 = Date.now();
    // Server-Timing: where a miss spends its time (cache, lookups, wiki, groq, more = second model and Llama, photo).
    const marks = [];
    let tLast = t0;
    const mark = (name) => { const now = Date.now(); marks.push(`${name};dur=${now - tLast}`); tLast = now; };
    const timed = (r) => (r.headers.set("server-timing", marks.join(", ")), r);

    // An identical question (normalized) inside the TTL is served from the Cache API: no AI, no neurons.
    // Follow-up turns depend on the conversation, so they skip the cache. The cache read and the day's counts
    // (a Durable Object round trip) run side by side.
    const cKey = turns.length === 0 ? cacheUrl(url.origin, more ? `more: ${q}` : q) : null;
    // The Wikipedia search depends only on the question, so it starts now, beside the cache read and the counts
    // (a Durable Object round trip once the 30 s memo is cold). A hit wastes one free search.
    // A bare follow-up ("and in celsius?") searches badly alone, so lead with the last question.
    // A subject of a letter or two ("who created c") finds the wrong pages ("The Who"), so it gets no reference at all.
    const contextP = tinySubject(q) && !turns.length ? Promise.resolve({ text: "", pages: [] }) : freshContext(turns.length ? `${turns[turns.length - 1].q} ${q}` : q);
    const [counts, hit] = await Promise.all([loadCounts(url.origin, env), cKey ? cacheGet(cKey) : null]);
    mark("cache");
    if (hit) {
      counts.cacheHits++;
      await later(saveCounts(url.origin, counts, env));
      return new Response(hit, { headers: { "content-type": "application/json", ...CORS } });
    }
    const figure = turns.length ? null : await canadaFigure(q);
    if (figure) return json({ answer: figure, source: "Bank of Canada" });
    const wage = turns.length ? null : await minimumWage(q);
    if (wage) return json({ answer: wage, source: "Government of Canada" });
    const compared = turns.length ? null : await comparePopulation(q);
    if (compared) return json({ ...compared, source: "Wikidata" });
    mark("lookups");
    // Past the daily estimate: no AI call. The client shows its resting note because aiError is set.
    const resting = () => json({ answer: "UNKNOWN", resting: true, aiError: BUDGET_NOTE });
    if (overBudget(counts) && !env.GROQ_KEY) return resting();

    // A plain settled fact on Groq waits for Wikipedia only until WIKI_WAIT_MS into the request: the search is about
    // 420 ms, but a slow or throttled one held the answer for seconds. Dates, numbers, firsts, changing facts,
    // follow-ups and "tell me more" always wait. Pages that land while Groq answers still give the photo and the refs.
    let context = "", pages = [];
    const reference = contextP.then((c) => { ({ text: context, pages } = c); return false; });
    const canSkip = env.GROQ_KEY && !env.SAMANTHA_URL && !more && !turns.length && !needsSecondModel(q) && ttlFor(q) === TTL_STABLE;
    const wikiLeft = Math.max(0, Number(env.WIKI_WAIT_MS ?? 600) - (Date.now() - t0));
    let late = await (canSkip ? Promise.race([reference, new Promise((ok) => setTimeout(() => ok(true), wikiLeft))]) : reference);
    mark("wiki");
    // Set only when an AI call threw and the answer is UNKNOWN because of it (see the flow below).
    const aiFailures = [];
    // Every reply goes through here. Known answers are cached (UNKNOWN and errors never are), and the counts are saved.
    const finish = async (o) => {
      mark("more");
      const known = o.answer !== "UNKNOWN";
      // A disagreement has no photo: the sources do not say which answer is right, so no picture leans either way.
      const photo = known && !o.disagree ? await photoFor(q, o.answer, pages) : null;
      mark("photo");
      const refs = known ? groundingRefs(o.answer, pages, q) : [];
      const topic = known ? topicOf(photo?.page, refs) : null;
      const body = { ...o, ...(photo ? { image: photo.image } : {}), ...(refs.length ? { refs } : {}), ...(topic || {}) };
      // An answer given without its reference is kept six hours, not three days.
      if (cKey && known && !o.aiError) await later(cachePut(cKey, body, late ? Math.min(ttlFor(q), TTL_CACHE) : ttlFor(q)));
      // Keyed by the first source that answered (Groq, Qwen, Gemma), whole request time as the user felt it.
      if (o.source) counts.sample = { source: o.source.split(" ")[0], ms: Date.now() - t0 };
      counts.misses++;
      await later(saveCounts(url.origin, counts, env));
      return timed(json(body));
    };
    const today = new Date().toISOString().slice(0, 10);
    const system = () =>
      `${more ? SYSTEM_MORE : SYSTEM} Today is ${today}. Your training data is out of date; when the reference text below ` +
      `covers the question, trust it over your memory. Never mention the reference text.` + (context ? ` ${GROUNDED}` : "") + (context ? `\n\nReference (live Wikipedia):\n${context}` : "");
    const messages = [
      { role: "system", content: system() },
      ...turns.flatMap((t) => [
        { role: "user", content: `${t.q} /no_think` },
        { role: "assistant", content: t.a },
      ]),
      // The model gets the same Earth rewrite the search does ("tallest mountain on Earth"): gpt-oss answered
      // Olympus Mons from memory with only the system prompt and the grounding saying Earth.
      { role: "user", content: `${earthTerm(q)} /no_think` },
    ];
    const ask = (model) =>
      env.AI.run(model, {
        messages,
        temperature: 0,
        max_tokens: more ? 240 : 80, // ponytail: neurons bill per token; a sentence never needs 600
      })
        .then((d) => {
          const msg = d?.choices?.[0]?.message;
          // Reasoning models sometimes hit max_tokens mid-thought and leave content null;
          // fall back to the last sentence of the reasoning trace.
          return cleanReply(d?.response || msg?.content || msg?.reasoning?.split(/(?<=[.!?])\s+/).pop() || "");
        })
        .catch((e) => {
          lastAiError = aiErrorText(e);
          aiFailures.push(lastAiError);
          return "UNKNOWN";
        });
    // The free Groq models in order. Null when there is no key or every model refused (cap, error), so Workers AI takes over.
    const groqCall = (model) => {
      counts.groqCalls++;
      return fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: { authorization: `Bearer ${env.GROQ_KEY}`, "content-type": "application/json" },
        body: JSON.stringify({ model, messages, temperature: 0, ...groqParams(model, more) }),
        // A hung model hands over like a refused one (tryGroq's catch); Groq normally answers in well under 2 s.
        signal: AbortSignal.timeout(Number(env.GROQ_TIMEOUT_MS ?? 8000)),
      });
    };
    // One model: its answer, or null when it refused (cap, error). A bare 429 with no retry-after is a per-minute burst.
    let burst = false;
    const tryGroq = async (model) => {
      if (Date.now() < (groqCooldown.get(model) || 0)) return null;
      try {
        let r = await groqCall(model);
        // A per-minute cap clears in seconds: wait out a short retry-after once before giving the model up.
        const ra = r.headers.get("retry-after");
        const wait = ra == null ? NaN : Number(ra);
        if (r.status === 429 && wait >= 0 && wait <= 3) {
          counts.groqRefused++;
          await new Promise((ok) => setTimeout(ok, wait * 1000));
          r = await groqCall(model);
        }
        if (r.status === 429 && Number.isNaN(wait)) burst = true;
        if (r.status === 429 && wait > 3) groqCooldown.set(model, Date.now() + wait * 1000);
        if (!r.ok) { counts.groqRefused++; return null; }
        const d = await r.json();
        // gpt-oss italicizes titles (*War and Peace*); the answer is plain text.
        return cleanReply((d?.choices?.[0]?.message?.content || "").replace(/\*/g, ""));
      } catch {
        return null;
      }
    };
    // gpt-oss-120b answers in about 0.3 s but spikes past 1 s (0.7 to 1.4 s on 2026-11-15). Past GROQ_HEDGE_MS a
    // second copy of the same request goes out and the first answer back wins: same model, same answer, and the
    // extra call only on the slow ones. Null only when every copy refused, so the next model takes over as before.
    const hedged = (model) => new Promise((done) => {
      let open = 1, over = false;
      const take = (a) => {
        if (over) return;
        if (a !== null || --open === 0) { over = true; clearTimeout(timer); done(a); }
      };
      const timer = setTimeout(() => { if (!over) { open++; tryGroq(model).then(take); } }, Number(env.GROQ_HEDGE_MS ?? 500));
      tryGroq(model).then(take);
    });
    const askGroq = async () => {
      for (const model of GROQ_MODELS) {
        const a = await (model === GROQ_MODELS[0] ? hedged(model) : tryGroq(model));
        if (a !== null) return a;
      }
      // Every model refused with a bare 429: a burst, not the day's cap. One breath, then the first model once more,
      // so a few simultaneous questions do not all land on Workers AI (or on the resting note past its budget).
      if (burst) {
        await new Promise((ok) => setTimeout(ok, Number(env.GROQ_BURST_WAIT_MS ?? 2000)));
        return tryGroq(GROQ_MODELS[0]);
      }
      return null;
    };
    // Samantha, the local 9B model, when SAMANTHA_URL (a tunnel to the Mini's oMLX) is set. Null on any error or
    // timeout, so Groq takes over the moment the Mini is off.
    const askSamantha = async () => {
      try {
        const r = await fetch(`${env.SAMANTHA_URL}/v1/chat/completions`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ model: "Qwen3.5-9B-OptiQ-4bit", messages, temperature: 0, max_tokens: more ? 240 : 80, chat_template_kwargs: { enable_thinking: false } }),
          signal: AbortSignal.timeout(Number(env.SAMANTHA_TIMEOUT_MS ?? 8000)),
        });
        if (!r.ok) return null;
        const d = await r.json();
        const a = cleanReply((d?.choices?.[0]?.message?.content || "").replace(/\*/g, ""));
        return a === "UNKNOWN" ? null : a;
      } catch {
        return null;
      }
    };
    const cleanReply = (text) => {
      // Models narrate the grounding ("not mentioned in the provided reference") instead of
      // saying UNKNOWN; treat that as UNKNOWN so the client falls through to DDG/Wikipedia.
      // The same goes for the model quoting its own rules back ("The instructions say: ... reply exactly UNKNOWN").
      // "Reference" alone is a normal word: a haiku's "seasonal reference" turned a good answer into UNKNOWN.
      // A good answer that ends "..., according to the reference" keeps its figure; only the attribution goes.
      text = text.replace(/,?\s+(according to|per|based on|as (stated|given|noted) in|from) the (provided |given )?reference( text)?(?=[.,;!]|$)/i, "");
      // A model sometimes glues UNKNOWN to a good answer ("5UNKNOWN"): the answer stays.
      text = delatex(text.replace(/(?<=\S)\s*UNKNOWN\s*$/, ""));
      if (/\b(the|provided|this|given) reference\b(?! (daily|intake|value|range|dose|amount))|\breference text\b|\bprovided (text|context)\b|reply exactly|\bthe instructions?\b|\bUNKNOWN\b|\bconstraints?\b|^\s*[*-]\s|\btoday is \d{4}-\d{2}-\d{2}/i.test(text)) { console.log("cleanReply rejected:", text.slice(0, 200)); return "UNKNOWN"; }
      // Telling the models today's date makes them echo it: "As of today, October 11, 2026, the CEO is X."
      // The date is ours, not the answer's; drop the preamble and recapitalize.
      // A model sometimes says it twice ("William Shakespeare.William Shakespeare."): one copy. Only a full sentence
      // repeated whole, so "Bora Bora" stays.
      const clean = text.trim().replace(/^as of (today,? )?(\w+ \d{1,2},? \d{4}|\d{4}-\d{2}-\d{2}|\d{4})?,?\s*/i, "")
        .replace(/^(.{3,}?[.!?])\s*\1$/s, "$1");
      // A reply with no letter or digit in any script (a stray "*" from a reasoning trace) is no answer; "东京。" is one.
      // Math keeps its case: "x = 3", "x^2 + x + 1", "sin x", "log(2)", "f⁻¹(x)" are not sentences to capitalize.
      const math = /^(?:[a-z](?=\s*[=^<>≤≥+\-*/²³]|\d|$)|(?:sin|cos|tan|csc|sec|cot|log|ln)\b|f\s*[(⁻])/.test(clean);
      return /[\p{L}\p{N}]/u.test(clean) ? (math ? clean : clean[0].toUpperCase() + clean.slice(1)) : "UNKNOWN";
    };

    // Every model call goes through askCounted so the day's estimate sees it, failures included.
    const askCounted = (model) => {
      counts.aiCalls++;
      return ask(model);
    };
    // One house model first. The second model runs only when the first gave no answer, or when the question
    // is time-sensitive, asks a date, or has a number: the cases where a "Sources disagree" card is worth a call.
    // Groq answers first when it can; past the Workers AI estimate its answer (or UNKNOWN) is final.
    const samantha = env.SAMANTHA_URL ? await askSamantha() : null;
    if (samantha !== null) return finish({ answer: samantha, source: "Samantha" });
    // When the second model will run anyway (a date, a number, a changing fact), it starts now, beside the first:
    // same calls, but the slow one no longer waits for the other (p50 went over 2 s with them in a row).
    const early = !more && needsSecondModel(q) && !overBudget(counts) ? askCounted(GEMMA) : null;
    let groq = env.GROQ_KEY ? await askGroq() : null;
    // No answer without the reference: wait for it after all, and every model from here on gets it.
    if (late && (groq === null || groq === "UNKNOWN")) {
      late = await reference;
      messages[0] = { role: "system", content: system() };
      if (groq !== null && context) groq = await askGroq();
    }
    mark("groq");
    if (groq === null && overBudget(counts)) return resting();
    const [first, house] = groq !== null ? [groq, "Groq"] : [await askCounted(QWEN), "Qwen"];
    // "Tell me more" never asks a second model: three sentences from two models never match word for word.
    if (first !== "UNKNOWN" && (more || !needsSecondModel(q) || overBudget(counts))) return finish({ answer: first, source: house });
    if (overBudget(counts)) return resting();
    const grounding = pages.map((p) => p.extract || "").join(" ");
    // Live Wikipedia already names every key fact of the first answer ("1989"): a second model cannot change the
    // reply, so it is not waited on. A changing fact needs more: one sentence that names them as current. Without it, it waits.
    if (first !== "UNKNOWN" && (isTimeSensitive(q) ? groundedNow : groundedBy)(first, grounding, q)) return finish({ answer: first, source: house });
    // Otherwise the second model gets a short deadline once the first has answered; late counts as UNKNOWN,
    // so the first answer stands. Gemma on Workers AI took 0.6 to 2.3 s on dates (2026-11-15) and never changed one.
    const pending = early ?? askCounted(GEMMA);
    const second = first === "UNKNOWN" ? await pending
      : await Promise.race([pending, new Promise((ok) => setTimeout(() => ok("UNKNOWN"), Number(env.SECOND_WAIT_MS ?? 700)))]);

    // The client shows `source` under the answer, so it names only the models that actually produced it.
    // A reference with no figure makes both models say UNKNOWN to a settled question ("how much vitamin d do
    // adults need" got the deficiency intro). One more try without the reference, never for a changing fact.
    if (first === "UNKNOWN" && second === "UNKNOWN" && context && !isTimeSensitive(q) && !more && !overBudget(counts)) {
      messages[0] = { role: "system", content: `${SYSTEM} Today is ${today}.` };
      const g = env.GROQ_KEY ? await askGroq() : null;
      const memory = g !== null ? g : await askCounted(QWEN);
      if (memory !== "UNKNOWN") return finish({ answer: memory, source: g !== null ? "Groq" : "Qwen" });
    }
    if (first === "UNKNOWN" && second === "UNKNOWN")
      return finish({ answer: "UNKNOWN", ...(aiFailures.length ? { aiError: aiFailures[aiFailures.length - 1] } : {}) });
    if (first === "UNKNOWN") return finish({ answer: second, source: "Gemma" });
    if (second === "UNKNOWN") return finish({ answer: first, source: house });
    // Same key facts in other words ("9 November 1989" and "November 9, 1989") agree; a word-for-word test called Llama on every date.
    if (agree(first, second, q)) return finish({ answer: first, source: `Gemma + ${house}` });

    // Qwen and Gemma disagree. Rather than let Qwen arbitrate its own dispute, ask a third,
    // independent model and take the majority. Only adds fields (disagree, alts) when the reference does not settle it.
    const dis = disagreement(first, second, grounding, q);
    const third = await askCounted(LLAMA);
    if (third !== "UNKNOWN") {
      if (agree(third, first, q)) return finish({ answer: first, source: `${house} + Llama`, ...dis });
      if (agree(third, second, q)) return finish({ answer: second, source: "Gemma + Llama", ...dis });
    }

    // All three differ (or Llama said UNKNOWN). No synthesis call any more: the house model's answer, with
    // both answers in alts when the reference does not settle the clash.
    return finish({ answer: first, source: house, ...dis });
}

// Yahoo's chart API: keyless, but it wants a browser user agent. A name ("apple") is looked up to its ticker
// through Yahoo's search first. {symbol, name, price, currency, pct, time}, or {error} and never a made-up number.
const YAHOO = { "user-agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 15_0) nimble-answers/1.0" };
export async function stockQuote(term) {
  const t = String(term || "").trim();
  if (!/^[a-z0-9 .&'-]{1,40}$/i.test(t)) return { error: "bad quote" };
  const chart = async (sym) => {
    try {
      const r = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?range=1d&interval=1d`, { headers: YAHOO, signal: AbortSignal.timeout(5000) });
      const m = r.ok ? (await r.json())?.chart?.result?.[0]?.meta : null;
      return m && typeof m.regularMarketPrice === "number" && isFinite(m.regularMarketPrice) ? m : null;
    } catch { return null; }
  };
  let m = /^[a-z]{1,5}$/i.test(t) ? await chart(t.toUpperCase()) : null;
  if (!m) {
    try {
      const r = await fetch(`https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(t)}&quotesCount=5&newsCount=0`, { headers: YAHOO, signal: AbortSignal.timeout(5000) });
      const hit = r.ok ? (await r.json())?.quotes?.find((x) => x.quoteType === "EQUITY" && x.symbol) : null;
      if (hit) m = await chart(hit.symbol);
    } catch {}
  }
  if (!m) return { error: "no quote" };
  const pct = typeof m.regularMarketChangePercent === "number" && isFinite(m.regularMarketChangePercent) ? m.regularMarketChangePercent : null;
  return { symbol: m.symbol, name: m.longName || m.shortName || m.symbol, price: m.regularMarketPrice, currency: m.currency || "USD", pct,
    time: new Date((m.regularMarketTime || Date.now() / 1000) * 1000).toISOString(), ts: m.regularMarketTime || Math.floor(Date.now() / 1000) };
}

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, DELETE, OPTIONS",
  "access-control-allow-headers": "content-type, authorization, x-api-key",
};

// Two models rarely emit byte-identical sentences even when they agree, so lowercase +
// strip punctuation + collapse whitespace before comparing, instead of paying for a
// synthesis call on every near-duplicate answer.
function normalize(s) {
  return s.toLowerCase().replace(/[^\w\s]/g, "").replace(/\s+/g, " ").trim();
}

// Disagreement. Two answers agree unless they clash on a key token: a number or year that only one of
// them carries and the other does not, or a proper noun the question does not already name. Words both
// answers share never count, so "Apple's CEO is Tim Cook" and "Apple's CEO is Satya Nadella" clash on the names.
const PLAIN = new Set(("the a an it its he she they them this that these those in on at of as is was are were be been and or but " +
  "for from with by to after before during since until today yes no not also one most many several some there both each every all any").split(" "));
const isUnknown = (s) => !s || /^\s*UNKNOWN\s*$/i.test(s);
// Numbers ("1,200" reads as 1200) and capitalised words, lowercased. Question words and question numbers are not the answer's, so they are dropped.
function keyTokens(s, q = "") {
  const text = String(s).replace(/(\d),(?=\d{3}\b)/g, "$1");
  const asked = new Set(String(q).toLowerCase().match(/[a-z]+|\d+(?:\.\d+)?/g) || []);
  const nums = new Set((text.match(/\d+(?:\.\d+)?/g) || []).filter((n) => !asked.has(n)));
  const names = new Set();
  for (const m of text.matchAll(/\b[A-Z][\w'’-]*/g)) {
    const w = m[0].replace(/['’]s$/, "").toLowerCase();
    if (w.length > 1 && !PLAIN.has(w) && !asked.has(w)) names.add(w);
  }
  return { nums, names };
}
// Names match when one is a prefix of the other ("tim" and "timothy"); numbers match exactly.
const sameName = (a, b) => a === b || (a.length >= 3 && b.length >= 3 && (a.startsWith(b) || b.startsWith(a)));
// The key tokens that clash: a number or name one answer has and the other lacks, but only when both
// answers each have such a token. One-sided extras ("... and Jeff Williams") are not a clash.
function clashTokens(ka, kb) {
  const only = (x, y) => ({
    nums: [...x.nums].filter((t) => !y.nums.has(t)),
    names: [...x.names].filter((t) => ![...y.names].some((u) => sameName(t, u))),
  });
  const a = only(ka, kb), b = only(kb, ka), out = [];
  if (a.nums.length && b.nums.length) out.push(...a.nums, ...b.nums);
  if (a.names.length && b.names.length) out.push(...a.names, ...b.names);
  return out;
}
export function agree(a, b, q = "") {
  if (isUnknown(a) || isUnknown(b)) return true;
  if (normalize(a) === normalize(b)) return true;
  return clashTokens(keyTokens(a, q), keyTokens(b, q)).length === 0;
}
// True when the reference text names every key token (number or name the question did not give) of the answer,
// and the answer has at least one. "1912." against a Titanic page that says 1912 is grounded.
export function groundedBy(answer, grounding, q = "") {
  if (isUnknown(answer) || !grounding) return false;
  const { nums, names } = keyTokens(answer, q);
  if (!nums.size && !names.size) return false;
  const words = new Set(String(grounding).replace(/(\d),(?=\d{3}\b)/g, "$1").toLowerCase().match(/[a-z0-9]+(?:\.\d+)?/g) || []);
  return [...nums, ...names].every((t) => words.has(t));
}
// The same for a changing fact ("who is the prime minister of canada"): one sentence names every key token and says it
// holds now. A page also names past holders, so a sentence that mentions one does not count.
const HOLDS_NOW = /\b(current|currently|incumbent)\b|\bhas (been|served|led|held)\b.*\bsince\b/i;
const HELD_BEFORE = /\b(former|formerly|previous|previously|until|predecessor|succeeded|succeeding|replaced|replacing)\b/i;
export function groundedNow(answer, grounding, q = "") {
  return String(grounding).split(/(?<=[.!?])\s+|\n+/)
    .some((s) => HOLDS_NOW.test(s) && !HELD_BEFORE.test(s) && groundedBy(answer, s, q));
}
// The fields to add to a reply: {} when the answers agree, or when a reference names one of the tokens
// they clash on (the reference settles it). Otherwise both answers with their model names, and no pick.
export function disagreement(qwen, gemma, grounding, q = "") {
  if (isUnknown(qwen) || isUnknown(gemma)) return {};
  const clash = clashTokens(keyTokens(qwen, q), keyTokens(gemma, q));
  if (!clash.length) return {};
  const words = new Set(String(grounding).replace(/(\d),(?=\d{3}\b)/g, "$1").toLowerCase().match(/[a-z0-9]+(?:\.\d+)?/g) || []);
  if (clash.some((t) => words.has(t))) return {};
  return { disagree: true, alts: [{ model: "Qwen3 30B", answer: qwen }, { model: "Gemma 4 26B", answer: gemma }] };
}

function decodeEntity(_, e) {
  e = e.toLowerCase();
  if (e[0] === "#") return String.fromCodePoint(e[1] === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10) || 32);
  return { amp: "&", quot: '"', apos: "'", nbsp: " ", lt: "<", gt: ">" }[e];
}

// Keyless news. Outlets come in FEEDS order and are interleaved, so the top three span outlets.
// A place keeps only items that name it; when fewer than three do, Google News search for the
// place tops up (its <source> tag names the outlet). Never unrelated headlines under a place.
const NEWS_FEEDS = [
  ["BBC", "https://feeds.bbci.co.uk/news/world/rss.xml"],
  ["CBC", "https://www.cbc.ca/webfeed/rss/rss-topstories"],
  ["NPR", "https://feeds.npr.org/1001/rss.xml"],
  ["The Guardian", "https://www.theguardian.com/world/rss"],
  ["Global News", "https://globalnews.ca/feed/"],
];
async function news(place) {
  const lists = await Promise.all(
    NEWS_FEEDS.map(([outlet, feed]) => feedItems(feed, outlet, place)),
  );
  let items = interleave(lists).slice(0, 3);
  if (place && items.length < 3) {
    const search = await feedItems(
      `https://news.google.com/rss/search?q=${encodeURIComponent(place)}&hl=en-CA&gl=CA&ceid=CA:en`,
      "",
      "",
    );
    const seen = new Set(items.map((i) => i.url));
    items = [...items, ...search.filter((i) => i.outlet && !seen.has(i.url))].slice(0, 3);
  }
  return items;
}

async function feedItems(feed, outlet, place) {
  try {
    const r = await fetch(feed, {
      headers: { "user-agent": "nimble-answers/1.0 (trommatic.workers.dev)" },
      signal: AbortSignal.timeout(5000),
      cf: { cacheTtl: 300, cacheEverything: true },
    });
    if (!r.ok) return [];
    const xml = await r.text();
    const items = [...xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)]
      .map((m) => newsItem(m[1], outlet))
      .filter(Boolean);
    const keep = place ? items.filter((i) => `${i.title} ${i.sentence}`.toLowerCase().includes(place.toLowerCase())) : items;
    return keep.slice(0, 5);
  } catch {
    return [];
  }
}

// A picture URL from a page or feed: https only, relative links resolved against base, and the
// width and height kept when the source states them. Anything else is no picture.
function safeImage(raw, base, width, height) {
  if (!raw) return null;
  try {
    const u = new URL(decodeAttr(raw), base);
    if (u.protocol !== "https:") return null;
    const n = (v) => (/^\d{1,5}$/.test(v || "") ? Number(v) : null);
    return { url: u.href, width: n(width), height: n(height) };
  } catch {
    return null;
  }
}
// Attribute values come with &amp; and friends. Only the entities we decode elsewhere.
function decodeAttr(s) {
  return s.replace(/&(#x?[0-9a-f]+|amp|quot|apos|nbsp|lt|gt);/gi, decodeEntity);
}

function newsItem(block, fallbackOutlet) {
  const tag = (name) => {
    const m = block.match(new RegExp(`<${name}\\b[^>]*>([\\s\\S]*?)<\\/${name}>`, "i"));
    return m ? m[1] : "";
  };
  // Strip tags, decode entities, then once more for double-encoded feeds ("&amp;lt;img&amp;gt;").
  const plain = (raw) => {
    let t = raw.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1");
    for (let i = 0; i < 2; i++) t = t.replace(/<[^>]+>/g, " ").replace(/&(#x?[0-9a-f]+|amp|quot|apos|nbsp|lt|gt);/gi, decodeEntity);
    return t.replace(/\s*[\u2013\u2014]\s*/g, ", ").replace(/\s+/g, " ").trim();
  };
  const url = plain(tag("link"));
  if (!/^https?:\/\//i.test(url)) return null;
  const sourceTag = block.match(/<source\b[^>]*>([\s\S]*?)<\/source>/i);
  const outlet = sourceTag ? plain(sourceTag[1]) : fallbackOutlet;
  let title = plain(tag("title")).replace(/\s-\s[^-]+$/, (m) => (sourceTag ? "" : m));
  if (!title) return null;
  // A story photo: media:thumbnail first, then an image enclosure. Attribute order varies, so match each attribute alone.
  const attr = (el, name) => el.match(new RegExp(`\\b${name}=["']([^"']*)["']`, "i"))?.[1];
  const media = block.match(/<media:thumbnail\b[^>]*>/i)?.[0];
  const enclosure = [...block.matchAll(/<enclosure\b[^>]*>/gi)].map((m) => m[0]).find((e) => /type=["']image\//i.test(e));
  const pic = media ? { el: media, url: attr(media, "url") } : enclosure ? { el: enclosure, url: attr(enclosure, "url") } : null;
  const image = pic ? safeImage(pic.url, url, attr(pic.el, "width"), attr(pic.el, "height")) : null;
  // The first sentence of the description is the body; the headline stands in when it is empty.
  const desc = plain(tag("description")).replace(/\s*\.\.\.$/, "");
  const sentences = desc.split(/(?<=[.!?])\s+(?=[A-Z0-9"(])/);
  // Google News descriptions repeat the headline and the outlet, so their headline is the sentence.
  let sentence = !sourceTag && sentences[0] && sentences[0].length >= 40 ? sentences[0] : title;
  if (sentence.length > 220) sentence = sentence.slice(0, 217).replace(/\s+\S*$/, "") + "...";
  if (!/[.!?]$/.test(sentence)) sentence += ".";
  return { title, sentence, outlet, url, image };
}

function interleave(lists) {
  const out = [];
  for (let i = 0; i < Math.max(0, ...lists.map((l) => l.length)); i++) for (const l of lists) if (l[i]) out.push(l[i]);
  return out;
}

// The review key rides in the Authorization header, never the URL: request URLs land in the Worker's logs.
const reviewer = (req, env) => !!env.REPORTS_KEY && (req.headers.get("authorization") || "") === `Bearer ${env.REPORTS_KEY}`;

// POST /report {q, answer}: someone says an answer is wrong. Text only, no IP kept, behind the same 20/min limit.
// GET /report with "Authorization: Bearer REPORTS_KEY" lists them for review; each one becomes an exam question.
export async function report(req, url, env) {
  const box = env.COUNTS?.get(env.COUNTS.idFromName("global"));
  if (!box) return json({ error: "no store" }, 503);
  if (req.method === "GET") {
    if (!reviewer(req, env)) return json({ error: "bad key" }, 403);
    return json(await (await box.fetch("https://counts/report")).json());
  }
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  const { success } = await env.RATE_LIMITER.limit({ key: req.headers.get("cf-connecting-ip") || "unknown" });
  if (!success) return json({ error: "rate limited" }, 429);
  const b = await req.json().catch(() => null);
  const q = String(b?.q ?? "").trim().slice(0, 300), answer = String(b?.answer ?? "").trim().slice(0, 500);
  if (!q) return json({ error: "no question" }, 400);
  await box.fetch("https://counts/report", { method: "POST", body: JSON.stringify({ q, answer, at: new Date().toISOString() }) });
  // The reported answer leaves this data center's cache now, so a fix reaches the next asker instead of waiting out
  // the TTL (three days for a settled fact). Anyone can do this, but it only costs a fresh answer, behind the limit.
  const s = store();
  if (s?.delete) await Promise.all([q, `more: ${q}`].map((k) => s.delete(new Request(cacheUrl(url.origin, k))).catch(() => false)));
  return json({ ok: true });
}

// Free API keys, made and revoked on docs/keys.html. Only a key's SHA-256 is stored, so a lost key cannot be read back.
const FREE_KEY = /^nimble_[0-9a-f]{40}$/;
const sentKey = (req) => (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "") || req.headers.get("x-api-key") || "";
const hex = (bytes) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");
const sha256 = async (text) => hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
// GET says whether the key is known, POST adds it, DELETE removes it. Null without the Durable Object.
async function keyStore(env, key, method = "GET") {
  const box = env.COUNTS?.get(env.COUNTS.idFromName("global"));
  if (!box) return null;
  const id = await sha256(key);
  return (await box.fetch(`https://counts/key/${id}`, { method })).json();
}
// POST /keys makes a key and shows it once. DELETE /keys, with the key sent as usual, revokes it at once.
async function selfServeKeys(req, env) {
  if (req.method !== "POST" && req.method !== "DELETE") return json({ error: "POST or DELETE only" }, 405);
  const { success } = await env.RATE_LIMITER.limit({ key: "keys:" + (req.headers.get("cf-connecting-ip") || "unknown") });
  if (!success) return json({ error: "rate limited" }, 429);
  const key = req.method === "POST" ? "nimble_" + hex(crypto.getRandomValues(new Uint8Array(20))) : sentKey(req);
  if (!FREE_KEY.test(key)) return json({ error: "bad key" }, 401);
  const kept = await keyStore(env, key, req.method);
  if (!kept) return json({ error: "no store" }, 503);
  if (!kept.known) return json({ error: "bad key" }, 401);
  return json(req.method === "POST" ? { key } : { ok: true });
}

// Accounts, used by docs/account.html. The page stretches the password (PBKDF2, 600,000 rounds, salted with the name)
// and sends only the 64 hex digits that come out, so the password itself never arrives here. Only a hash of those is stored.
// POST /account/register and /account/login {name, pass} return a token, "name.secret", good for 30 days.
// With "Authorization: Bearer <token>": GET /account says who it is, POST /account/logout ends it, DELETE /account removes everything.
const ACCOUNT_OPS = { "POST /account/register": "register", "POST /account/login": "login", "GET /account": "me", "POST /account/logout": "logout", "DELETE /account": "delete" };
const ACCOUNT_NAME = /^[a-z0-9_]{3,20}$/;
async function account(req, url, env) {
  const op = ACCOUNT_OPS[`${req.method} ${url.pathname}`];
  if (!op) return json({ error: "not found" }, 404);
  const limited = async (key) => !(await env.RATE_LIMITER.limit({ key })).success;
  if (await limited("account:" + (req.headers.get("cf-connecting-ip") || "unknown"))) return json({ error: "rate limited" }, 429);
  const box = env.COUNTS?.get(env.COUNTS.idFromName("global"));
  if (!box) return json({ error: "no store" }, 503);
  let name, pass, secret;
  if (op === "register" || op === "login") {
    const b = await req.json().catch(() => null);
    name = String(b?.name ?? "").trim().toLowerCase();
    if (!ACCOUNT_NAME.test(name) || !/^[0-9a-f]{64}$/.test(b?.pass)) return json({ error: "bad name or password" }, 400);
    // Guesses at one account share a bucket, whatever address they come from.
    if (op === "login" && (await limited("login:" + name))) return json({ error: "rate limited" }, 429);
    pass = await sha256(b.pass);
    secret = hex(crypto.getRandomValues(new Uint8Array(32)));
  } else {
    [name, secret] = sentKey(req).split(".");
    if (!ACCOUNT_NAME.test(name) || !secret) return json({ error: "signed out" }, 401);
  }
  const r = await (await box.fetch("https://counts/account", { method: "POST", body: JSON.stringify({ op, name, pass, session: await sha256(secret) }) })).json();
  if (!r.ok) return op === "register" ? json({ error: "name taken" }, 409) : json({ error: op === "login" ? "wrong name or password" : "signed out" }, 401);
  if (op === "me") return json({ name, made: r.made });
  return json(pass ? { name, token: `${name}.${secret}` } : { ok: true });
}

// POST /exam {score, total}, with the review key as a Bearer header: CI's exam run. /stats shows the last one.
export async function examScore(req, url, env) {
  const box = env.COUNTS?.get(env.COUNTS.idFromName("global"));
  if (!box) return json({ error: "no store" }, 503);
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  if (!reviewer(req, env)) return json({ error: "bad key" }, 403);
  const b = await req.json().catch(() => null);
  const score = Number(b?.score), total = Number(b?.total);
  if (!Number.isInteger(score) || !Number.isInteger(total) || total < 1 || score < 0 || score > total) return json({ error: "bad score" }, 400);
  await box.fetch("https://counts/exam", { method: "POST", body: JSON.stringify({ score, total, at: new Date().toISOString() }) });
  return json({ ok: true });
}

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { "content-type": "application/json", ...CORS },
  });
}
