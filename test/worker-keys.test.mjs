// Self-serve API keys: POST /keys makes one, it answers questions, DELETE /keys revokes it at once.
import test from "node:test";
import assert from "node:assert/strict";
import worker, { NimbleCounts } from "../worker/worker.js";

globalThis.fetch = async () => new Response(JSON.stringify({ batchcomplete: true }), { status: 200 });

function env(extra = {}) {
  const store = new Map(), used = [];
  const box = new NimbleCounts({ storage: { get: async (k) => store.get(k), put: async (k, v) => store.set(k, v), delete: async (k) => store.delete(k) } });
  return {
    store, used,
    COUNTS: { idFromName: () => "g", get: () => ({ fetch: (u, init) => box.fetch(new Request(u, init)) }) },
    RATE_LIMITER: { limit: async ({ key }) => { used.push(key); return { success: true }; } },
    API_LIMITER: { limit: async ({ key }) => { used.push(key); return { success: true }; } },
    AI: { run: async () => ({ response: "Paris." }) },
    ...extra,
  };
}
const keys = (e, method, key) => worker.fetch(new Request("https://w.example/keys", { method, headers: key ? { authorization: `Bearer ${key}` } : {} }), e);
const ask = (e, key) => worker.fetch(new Request("https://w.example/", { method: "POST", headers: { "x-api-key": key }, body: JSON.stringify({ q: "capital of france" }) }), e);

test("a key made on the page works until it is revoked", async () => {
  const e = env();
  const { key } = await (await keys(e, "POST")).json();
  assert.match(key, /^nimble_[0-9a-f]{40}$/);
  assert.equal((await ask(e, key)).status, 200);
  assert.equal((await keys(e, "DELETE", key)).status, 200);
  assert.equal((await ask(e, key)).status, 401);
  assert.equal((await keys(e, "DELETE", key)).status, 401);
});

test("only the hash of a key is stored", async () => {
  const e = env();
  const { key } = await (await keys(e, "POST")).json();
  assert.equal(e.store.size, 1);
  assert.ok(!JSON.stringify([...e.store]).includes(key.slice(7)));
});

test("a free key spends its own bucket and the one all free keys on that address share", async () => {
  const e = env();
  const { key } = await (await keys(e, "POST")).json();
  e.used.length = 0;
  await ask(e, key);
  assert.deepEqual(e.used, ["free:unknown", key]);
  const spent = { ...e, API_LIMITER: { limit: async ({ key: k }) => ({ success: !k.startsWith("free:") }) } };
  assert.equal((await ask(spent, key)).status, 429);
});

test("a made-up key, the wrong method, the rate limit and a missing store are refused", async () => {
  const e = env();
  assert.equal((await ask(e, "nimble_" + "0".repeat(40))).status, 401);
  assert.equal((await keys(e, "DELETE")).status, 401);
  assert.equal((await keys(e, "GET")).status, 405);
  assert.equal((await keys(env({ RATE_LIMITER: { limit: async () => ({ success: false }) } }), "POST")).status, 429);
  assert.equal((await keys(env({ COUNTS: undefined }), "POST")).status, 503);
});
