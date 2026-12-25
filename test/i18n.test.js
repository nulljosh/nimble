// Every locale carries every master key with real text, and the markup only asks for keys that exist.
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path");

const root = path.join(__dirname, "..");
const master = JSON.parse(fs.readFileSync(path.join(root, "i18n/strings.json"), "utf8"));
const { locales, webLocales } = master._meta;
const web = [...locales, ...webLocales];
const keys = Object.keys(master).filter(k => k !== "_meta");
const load = lng => JSON.parse(fs.readFileSync(path.join(root, "docs/locales", lng + ".json"), "utf8"));

test("the house locale set is there", () => {
  for (const l of ["en", "fr", "es", "zh", "pa", "de", "pt", "hi", "ja", "it", "ko", "ru", "nl", "tr", "pl"]) assert.ok(locales.includes(l), l);
});

test("the web has 32 languages, and the runtime offers each one", () => {
  const all = [...web, "ar", "he"]; // these two come from i18n/rtl.json
  assert.equal(new Set(all).size, 32);
  const js = fs.readFileSync(path.join(root, "docs/i18n.js"), "utf8");
  const supported = JSON.parse(js.match(/SUPPORTED = (\[[^\]]+\])/)[1]);
  assert.deepEqual([...supported].sort(), all.sort());
});

for (const lng of web) {
  test(`${lng} has every master key, none empty`, () => {
    const d = load(lng);
    for (const k of keys) {
      assert.equal(typeof d[k], "string", `${lng} is missing "${k}"`);
      assert.ok(d[k].trim().length > 0, `${lng} has an empty "${k}"`);
    }
  });
  test(`${lng} keeps the {s} and {n} slots the English has`, () => {
    const d = load(lng);
    for (const k of keys) for (const s of ["{s}", "{n}"]) assert.equal(d[k].includes(s), k.includes(s), `${lng} "${k}"`);
  });
}

test("Arabic and Hebrew carry every master key, with the same {slots}, and are cached offline", () => {
  const rtl = JSON.parse(fs.readFileSync(path.join(root, "i18n/rtl.json"), "utf8"));
  const sw = fs.readFileSync(path.join(root, "docs/sw.js"), "utf8");
  const braces = (t) => (t.match(/\{[a-z]+\}/g) || []).sort().join(",");
  for (const l of ["ar", "he"]) {
    const d = load(l);
    assert.deepEqual(Object.keys(d), keys, l);
    for (const k of keys) {
      assert.ok(d[k].trim(), `${l} has an empty "${k}"`);
      assert.equal(d[k], rtl[k][l], `${l} "${k}" is stale, run node scripts/i18n-gen.mjs`);
      assert.equal(braces(d[k]), braces(k), `${l} "${k}" slots`);
    }
    assert.ok(sw.includes(`locales/${l}.json`), l);
  }
});

test("the Apple apps' String Catalog has Arabic and Hebrew for every key", () => {
  const rtl = JSON.parse(fs.readFileSync(path.join(root, "i18n/rtl.json"), "utf8"));
  const { strings } = JSON.parse(fs.readFileSync(path.join(root, "Resources/Localizable.xcstrings"), "utf8"));
  const swift = (t) => t.replace(/\{n\d*\}/g, "%lld").replace(/\{s\}/g, "%@");
  for (const k of keys.filter((k) => !/^Download for (Windows|Android)$/.test(k)))
    for (const l of ["ar", "he"]) assert.equal(strings[swift(k)]?.localizations[l]?.stringUnit.value, swift(rtl[k][l]), `${l} "${k}", run node scripts/i18n-gen.mjs`);
});

test("locales are generated from the master, not hand edited", () => {
  const en = load("en");
  for (const k of keys) assert.equal(en[k], master[k].en);
});

test("every data-i18n key in the pages exists in the master", () => {
  for (const f of ["app.html", "index.html"]) {
    const html = fs.readFileSync(path.join(root, "docs", f), "utf8");
    for (const m of html.matchAll(/data-i18n(?:-[a-z-]+)?="([^"]+)"/g)) assert.ok(keys.includes(m[1]), `${f}: "${m[1]}"`);
  }
});

test("the offline shell caches the runtime and every locale", () => {
  const sw = fs.readFileSync(path.join(root, "docs/sw.js"), "utf8");
  assert.match(sw, /"i18n\.js"/);
  for (const l of web) assert.ok(sw.includes(`locales/${l}.json`), l);
});

// Android and desktop read the same master through a generated Kotlin table (scripts/i18n-gen.mjs).
const kotlin = JSON.parse(fs.readFileSync(path.join(root, "i18n/kotlin.json"), "utf8"));
const slots = (t) => (t.match(/\{[a-z]+\}/g) || []).sort().join(",");

test("kotlin.json carries every locale for every key, with the same {slots}", () => {
  for (const [k, row] of Object.entries(kotlin)) {
    assert.equal(row.en, k, `"${k}": en is the key`);
    for (const l of locales) {
      assert.ok(typeof row[l] === "string" && row[l].trim(), `"${k}" has no ${l}`);
      assert.equal(slots(row[l]), slots(k), `"${k}" ${l} slots`);
    }
  }
});

test("kotlin-more.json carries the web-only and right-to-left languages for every Compose string", () => {
  const more = JSON.parse(fs.readFileSync(path.join(root, "i18n/kotlin-more.json"), "utf8"));
  assert.deepEqual(Object.keys(more), Object.keys(kotlin));
  for (const [k, row] of Object.entries(more)) {
    for (const l of [...webLocales, "ar", "he"]) {
      assert.ok(typeof row[l] === "string" && row[l].trim(), `"${k}" has no ${l}`);
      assert.equal(slots(row[l]), slots(k), `"${k}" ${l} slots`);
    }
  }
});

test("every tr(\"...\") in the Kotlin UI is in the catalog, and the generated table has it", () => {
  const all = { ...master, ...kotlin }, table = fs.readFileSync(path.join(root, "kmp/shared/src/commonMain/kotlin/com/nulljosh/nimble/I18nTable.kt"), "utf8");
  const rtl = JSON.parse(fs.readFileSync(path.join(root, "i18n/rtl.json"), "utf8"));
  const dir = path.join(root, "kmp");
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? (["build", ".kotlin", ".gradle"].includes(e.name) || /Test$/.test(e.name) ? [] : walk(path.join(d, e.name))) : e.name.endsWith(".kt") ? [path.join(d, e.name)] : []);
  let used = 0;
  for (const f of walk(dir)) {
    if (/I18n(Table)?\.kt$/.test(f)) continue;
    for (const m of fs.readFileSync(f, "utf8").matchAll(/\btr\("((?:[^"\\]|\\.)*)"/g)) {
      used++;
      const key = m[1];
      assert.ok(all[key], `${path.basename(f)}: tr("${key}") is not in i18n/strings.json or i18n/kotlin.json`);
      assert.ok(table.includes(`"${key}" to mapOf`), `I18nTable.kt is stale for "${key}", run node scripts/i18n-gen.mjs`);
      for (const l of ["ar", "he"]) assert.equal(slots(rtl[key]?.[l] ?? ""), slots(key), `"${key}" ${l} slots`);
    }
  }
  assert.ok(used > 30, `expected the Compose UI to use tr(), found ${used}`);
});
