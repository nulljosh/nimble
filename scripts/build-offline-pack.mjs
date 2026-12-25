#!/usr/bin/env node
// Offline Wikipedia pack builder: Wikipedia's vital articles, then the most viewed, as intros -> docs/pack/wikipedia-top-v1.json.gz
// Usage: node scripts/build-offline-pack.mjs
// Keyless: Wikimedia pageviews (top lists) + Wikipedia REST summaries. Node built-ins only.
// Re-runs reuse PACK_CACHE (one JSON file per fetched summary), so a re-run is free.
// Each run starts from the committed pack and fetches what it can in its time budget, so the pack grows over runs.
import { mkdirSync, existsSync, readFileSync, writeFileSync, renameSync, unlinkSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname, resolve, join } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync, gunzipSync } from "node:zlib";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const OUT_DIR = resolve(root, "docs/pack");
const OUT = join(OUT_DIR, "wikipedia-top-v1.json.gz");
const CACHE = process.env.PACK_CACHE || "/private/tmp/claude-501/-Users-joshua/ccd069ce-bc60-4205-be42-ac96d855a019/scratchpad/packcache";
const UA = "NimbleOfflinePack/1.0 (https://nimble.jaybulb.com; info@jaybulb.com)";
const CAP = 52000;           // most titles tried, vital articles first; about 3% have no usable intro, so about 50,000 stay
const DAYS = 730;            // daily top lists merged into the ranking; 120 days may not name enough different articles
const EXTRACT_MAX = 1000;    // characters of whole sentences kept per entry (France's intro puts "Paris" past 600)
const CONCURRENCY = 3;
const SPACING_MS = 150;
const SIZE_BUDGET = 15 * 1024 * 1024;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const hash = (s) => createHash("sha1").update(s).digest("hex");
mkdirSync(CACHE, { recursive: true });

// --- polite client: max 3 in flight, 150ms between request starts, retry 429/5xx with backoff ---
let nextStart = 0, inFlight = 0;
const gate = [];
function acquire() {
  return new Promise((res) => { gate.push(res); pump(); });
}
function pump() {
  while (gate.length && inFlight < CONCURRENCY) {
    const now = Date.now();
    if (now < nextStart) { setTimeout(pump, nextStart - now); return; }
    nextStart = Date.now() + SPACING_MS;
    inFlight++;
    gate.shift()();
  }
}
function release() { inFlight--; pump(); }

async function politeGet(url) {
  for (let attempt = 0; attempt < 5; attempt++) {
    await acquire();
    let r;
    try {
      r = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json" } });
    } catch (e) {
      release();
      await sleep(2000 * 2 ** attempt);
      continue;
    }
    release();
    if (r.status === 404) return { status: 404 };
    if (r.status === 429 || r.status >= 500) {
      const ra = Number(r.headers.get("retry-after"));
      await sleep(ra > 0 ? ra * 1000 : 2000 * 2 ** attempt);
      continue;
    }
    if (!r.ok) return { status: r.status };
    return { status: 200, body: await r.json() };
  }
  return { status: 0 };
}

// Cached GET: stores {status, body} so a miss (404) is remembered too.
async function cachedGet(key, url) {
  const file = join(CACHE, hash(key) + ".json");
  if (existsSync(file)) {
    try { return JSON.parse(readFileSync(file, "utf8")); } catch { unlinkSync(file); } // a run killed mid-write: refetch
  }
  const res = await politeGet(url);
  if (res.status !== 200) return res; // failures and not-yet-published lists (404) stay uncached, next run retries them
  writeFileSync(file, JSON.stringify(res));
  return res;
}

// --- 1. candidates: last complete month, plus the last DAYS daily top lists, summed ---
function lastCompleteMonth(now = new Date()) {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
  return { y: d.getUTCFullYear(), m: String(d.getUTCMonth() + 1).padStart(2, "0") };
}
const BASE = "https://wikimedia.org/api/rest_v1/metrics/pageviews/top/en.wikipedia/all-access";
const NON_ARTICLE = /^(Main_Page|Special:|Wikipedia:|WP:|Portal:|File:|Help:|Template:|Template_talk:|Category:|Talk:|User:|User_talk:|Draft:|Module:|MediaWiki:|Book:|Project:|Wikipedia_talk:|TimedText:|Media:|Topic:|Gadget:|Index:)/i;
const isArticleTitle = (t) => t && !NON_ARTICLE.test(t) && t !== "-";
const MONTHS = "January|February|March|April|May|June|July|August|September|October|November|December";
// Lists, year pages, decade pages and day or month pages never answer a question: dropped before any summary is fetched.
const isSkippedTitle = (raw) => {
  const t = String(raw).replace(/_/g, " "); // pageview titles use underscores
  return /^List of /i.test(t) ||
  /\(disambiguation\)$/i.test(t) ||
  /^\d{1,4}s?( BC| AD)?$/.test(t) ||
  new RegExp(`^(${MONTHS})( \\d{1,2})?(,? \\d{1,4})?$`).test(t);
};
const pad = (n) => String(n).padStart(2, "0");
const dayPath = (d) => `${d.getUTCFullYear()}/${pad(d.getUTCMonth() + 1)}/${pad(d.getUTCDate())}`;

// Wikipedia's Vital Articles, level 4: about 10,000 core topics (DNA, Photosynthesis, Hamlet). The most-viewed list
// alone skews to films and celebrities, so the offline exam missed basics; these go first.
// The list is split across about 40 pages (People/Writers and journalists, Physical sciences/Chemistry): every
// non-redirect page under "Level 4/" (the old "Level/4/" paths are redirects) except drafts, removals, candidates and alerts.
async function vitalPages() {
  const r = await cachedGet("vital:pages", "https://en.wikipedia.org/w/api.php?action=query&list=allpages&apnamespace=4&apprefix=Vital_articles/Level_4/&apfilterredir=nonredirects&aplimit=max&format=json&formatversion=2");
  return (r.body?.query?.allpages || []).map((p) => p.title).filter((t) => !/alert|removed|draft|candidates/i.test(t));
}
// Topic packs: which of those pages (by the name after "Level 4/") feed each one.
const TOPICS = {
  science: /^(Physical sciences|Biology and health sciences|Mathematics)/,
  history: /^History/,
  geography: /^Geography/,
};
const topicTitles = Object.fromEntries(Object.keys(TOPICS).map((k) => [k, new Set()]));
async function vitalTitles() {
  const out = [];
  for (const page of await vitalPages()) {
    const topic = Object.keys(TOPICS).find((k) => TOPICS[k].test(page.split("Level 4/")[1] || ""));
    let cont = "";
    for (let i = 0; i < 20; i++) {
      const url = `https://en.wikipedia.org/w/api.php?action=query&prop=links&plnamespace=0&pllimit=max&format=json&formatversion=2&titles=${encodeURIComponent(page)}${cont ? "&plcontinue=" + encodeURIComponent(cont) : ""}`;
      const r = await cachedGet(`vital:${page}:${cont}`, url);
      if (r.status !== 200) break;
      for (const l of r.body?.query?.pages?.[0]?.links || []) {
        const title = l.title.replace(/ /g, "_");
        out.push(title);
        if (topic) topicTitles[topic].add(title);
      }
      cont = r.body?.continue?.plcontinue || "";
      if (!cont) break;
    }
  }
  console.log(`vital articles: ${out.length}`);
  return out;
}

async function candidates() {
  // The monthly top list lands a few days after the month ends (404 on Nov 3), so fall back a month.
  let monthly, ym;
  for (const back of [0, 1]) {
    const now = new Date();
    const { y, m } = lastCompleteMonth(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - back, 1)));
    ym = `${y}/${pad(m)}`;
    monthly = await cachedGet(`month:${ym}`, `${BASE}/${ym}/all-days`);
    if (monthly.status === 200) break;
  }
  if (monthly.status !== 200) throw new Error(`monthly pageviews failed: ${monthly.status}`);
  const score = new Map();
  for (const a of monthly.body.items[0].articles) if (isArticleTitle(a.article)) score.set(a.article, a.views);
  // Each day's top list (the endpoint is up to 1000 per call) adds its views to the score.
  // The endpoint lags about two days, so the window starts two days back.
  const start = Date.now() - 2 * 86400000;
  let days = 0;
  for (let i = 0; i < DAYS; i++) {
    const day = dayPath(new Date(start - i * 86400000));
    const r = await cachedGet(`day:${day}`, `${BASE}/${day}`);
    if (r.status !== 200) continue;
    days++;
    for (const a of r.body.items[0].articles) {
      if (!isArticleTitle(a.article)) continue;
      score.set(a.article, (score.get(a.article) || 0) + a.views);
    }
  }
  console.log(`daily lists merged: ${days} of ${DAYS}`);
  const viewed = [...score.entries()].sort((a, b) => b[1] - a[1]).map(([t]) => t);
  const ranked = [...new Set([...(await vitalTitles()).filter(isArticleTitle), ...viewed])];
  return { ym: `${ym.replace("/", "-")} plus ${DAYS} daily lists, vital articles first`, ranked };
}

// --- 2. summaries ---
// Whole sentences from the intro, up to EXTRACT_MAX characters. A first sentence longer than that is cut at a word.
function trimExtract(text) {
  const clean = String(text || "").replace(/\s*\((?:[^()]*\/[^()]*|\s*)\)/g, "").replace(/\s+/g, " ").trim();
  const sentences = clean.match(/[^.!?]+[.!?]+(?=\s|$)/g) || [];
  let out = "";
  for (const s of sentences) {
    const next = (out + " " + s.trim()).trim();
    if (next.length > EXTRACT_MAX) break;
    out = next;
  }
  if (!out) {
    out = clean;
    if (out.length > EXTRACT_MAX) {
      const cut = out.slice(0, EXTRACT_MAX);
      out = cut.slice(0, cut.lastIndexOf(" ")).replace(/[,;:\s]+$/, "") + "…";
    }
  }
  return out;
}

function aliasesFor(title) {
  const lower = title.toLowerCase();
  const set = new Set([lower]);
  const noParens = title.replace(/\s*\([^)]*\)\s*/g, " ").trim();
  if (noParens && noParens !== title) set.add(noParens.toLowerCase());
  if (/^the /i.test(title)) set.add(title.slice(4).toLowerCase());
  else set.add("the " + lower);
  set.delete(lower);
  return [...set].filter(Boolean);
}

const summaryUrl = (title) => `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/ /g, "_"))}`;

// The committed pack, by title. `f` is the day an entry was fetched; older packs have only their own build date.
function previousEntries() {
  if (!existsSync(OUT)) return new Map();
  const old = JSON.parse(gunzipSync(readFileSync(OUT)).toString("utf8"));
  return new Map(old.entries.map((e) => [e.t, { ...e, f: e.f || old.builtAt }]));
}

// The split build: one run cannot fetch every summary, so it takes new titles first, then the oldest entries, and
// keeps the committed pack's entry for whatever it did not reach (or could not fetch).
async function build() {
  // A batch stops itself after PACK_BUDGET_MS (default 9 minutes, the top lists included) so a foreground run always returns.
  const deadline = Date.now() + Number(process.env.PACK_BUDGET_MS || 9 * 60 * 1000);
  const { ym, ranked } = await candidates();
  console.log(`candidates after article filter: ${ranked.length} (pageviews ${ym})`);
  const previous = previousEntries();
  const oldFor = (title) => previous.get(title.replace(/_/g, " "));
  const pool = ranked.filter((t) => !isSkippedTitle(t)).slice(0, CAP);
  const age = (title) => oldFor(title)?.f || ""; // "" (not in the pack yet) sorts first
  const queue = [...pool].sort((a, b) => age(a).localeCompare(age(b)));
  const fresh = new Map(); // title -> entry, or null when the article should leave the pack
  const today = new Date().toISOString().slice(0, 10);
  let misses = 0, disambig = 0, failed = 0, processed = 0;
  const topics = Object.fromEntries(Object.keys(TOPICS).map((k) => [k, new Set()])); // canonical titles per topic
  for (const title of queue) {
    if (Date.now() > deadline) { console.log("batch time budget reached"); break; }
    processed++;
    if (processed % 500 === 0) console.log(`  processed ${processed}`);
    const res = await cachedGet(`summary:${title}`, summaryUrl(title));
    if (res.status === 404) { misses++; fresh.set(title, null); continue; }
    if (res.status !== 200) { failed++; continue; }
    const s = res.body;
    if (s.type === "disambiguation" || !s.extract) { disambig++; fresh.set(title, null); continue; }
    const canonical = s.title || title;
    if (isSkippedTitle(canonical)) { fresh.set(title, null); continue; }
    const u = s.content_urls?.desktop?.page || `https://en.wikipedia.org/wiki/${encodeURIComponent(canonical.replace(/ /g, "_"))}`;
    const entry = { t: canonical, d: s.description || "", e: trimExtract(s.extract), u, a: aliasesFor(canonical), f: today };
    if (s.thumbnail?.source) entry.i = s.thumbnail.source;
    fresh.set(title, entry);
  }
  const entries = [];
  const seen = new Set();
  for (const title of pool) { // back in rank order
    const entry = fresh.has(title) ? fresh.get(title) : oldFor(title);
    if (!entry) continue;
    for (const k in topics) if (topicTitles[k].has(title)) topics[k].add(entry.t);
    if (seen.has(entry.t)) continue;
    seen.add(entry.t);
    entries.push(entry);
  }
  console.log(`kept ${entries.length}; fetched ${processed}, missing ${misses}, disambiguation/no extract ${disambig}, failed ${failed}`);
  // Never publish a pack that lost more than a few entries.
  return { entries, topics, ym, complete: entries.length >= 0.95 * Math.min(CAP, previous.size) };
}

function pack(entries, ym) {
  const obj = {
    version: 1,
    // The oldest intro in the pack, so "as of" never claims a kept entry is newer than it is.
    builtAt: entries.reduce((min, e) => (e.f < min ? e.f : min), new Date().toISOString().slice(0, 10)),
    source: "Wikipedia, CC BY-SA 4.0",
    pageviews: ym,
    count: entries.length,
    entries,
  };
  return gzipSync(Buffer.from(JSON.stringify(obj)), { level: 9 });
}

const { entries, topics, ym, complete } = await build();
if (!complete) {
  // Too many entries lost: nothing is written. The cache holds the progress; run again to continue.
  console.log(`not done: only ${entries.length} entries. Run again to resume from the cache.`);
  process.exit(0);
}
let gz = pack(entries, ym);
console.log(`gzip size: ${(gz.length / 1024 / 1024).toFixed(2)} MB for ${entries.length} entries`);
if (gz.length >= SIZE_BUDGET) {
  // Over budget: trim the tail until it fits (the list is ranked, so the least-viewed go first).
  let n = entries.length;
  while (gz.length >= SIZE_BUDGET && n > 100) {
    n = Math.floor(n * 0.95);
    gz = pack(entries.slice(0, n), ym);
  }
  entries.length = n;
  console.log(`over budget; trimmed to ${n} entries, ${(gz.length / 1024 / 1024).toFixed(2)} MB`);
}
mkdirSync(OUT_DIR, { recursive: true });
function write(path, data) {
  writeFileSync(path + ".tmp", data);
  renameSync(path + ".tmp", path);
}
write(OUT, gz);
// Topic packs: the same entries and format, cut down to one subject, in the same order.
const topicIndex = {};
for (const [name, titles] of Object.entries(topics)) {
  const subset = entries.filter((e) => titles.has(e.t));
  if (!subset.length) { console.log(`topic ${name}: no entries, not written`); continue; }
  const file = `wikipedia-${name}-v1.json.gz`;
  const data = pack(subset, ym);
  write(join(OUT_DIR, file), data);
  topicIndex[name] = { file, bytes: data.length, count: subset.length };
  console.log(`topic ${name}: ${subset.length} entries, ${data.length} bytes`);
}
// index.json: the small file the app reads to label the download size, without fetching the pack.
// The full pack's "bytes" stays ahead of "topics": the Android app reads the first one it finds.
write(join(OUT_DIR, "index.json"), JSON.stringify({ version: 1, file: "wikipedia-top-v1.json.gz", bytes: gz.length, count: entries.length, builtAt: new Date().toISOString().slice(0, 10), pageviews: ym, topics: topicIndex }, null, 2) + "\n");
console.log(`wrote ${OUT}: ${entries.length} entries, ${gz.length} bytes`);
