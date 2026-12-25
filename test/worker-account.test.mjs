// Accounts: register, sign in, sign out and delete, all through the Worker's /account routes.
import test from "node:test";
import assert from "node:assert/strict";
import worker, { NimbleCounts } from "../worker/worker.js";

function env(extra = {}) {
  const store = new Map();
  const box = new NimbleCounts({ storage: { get: async (k) => store.get(k), put: async (k, v) => store.set(k, v), delete: async (k) => store.delete(k) } });
  return {
    store,
    COUNTS: { idFromName: () => "g", get: () => ({ fetch: (u, init) => box.fetch(new Request(u, init)) }) },
    RATE_LIMITER: { limit: async () => ({ success: true }) },
    ...extra,
  };
}
const PASS = "a".repeat(64), WRONG = "b".repeat(64);
const send = (e, path, body) => worker.fetch(new Request("https://w.example/account/" + path, { method: "POST", body: JSON.stringify(body) }), e);
const as = (e, method, token, path = "") => worker.fetch(new Request("https://w.example/account" + path, { method, headers: { authorization: `Bearer ${token}` } }), e);

test("register, sign out, sign in again", async () => {
  const e = env();
  const { token } = await (await send(e, "register", { name: "Ada_1", pass: PASS })).json();
  assert.equal((await (await as(e, "GET", token)).json()).name, "ada_1");
  assert.equal((await as(e, "POST", token, "/logout")).status, 200);
  assert.equal((await as(e, "GET", token)).status, 401);
  const again = await (await send(e, "login", { name: "ada_1", pass: PASS })).json();
  assert.equal((await as(e, "GET", again.token)).status, 200);
});

test("a wrong password, an unknown name and a made-up token are refused", async () => {
  const e = env();
  await send(e, "register", { name: "ada", pass: PASS });
  assert.equal((await send(e, "login", { name: "ada", pass: WRONG })).status, 401);
  assert.equal((await send(e, "login", { name: "bob", pass: PASS })).status, 401);
  for (const t of ["ada", "ada.", "ada." + "0".repeat(64), ""]) assert.equal((await as(e, "GET", t)).status, 401);
});

test("a taken name keeps its first owner", async () => {
  const e = env();
  await send(e, "register", { name: "ada", pass: PASS });
  assert.equal((await send(e, "register", { name: "ADA", pass: WRONG })).status, 409);
  assert.equal((await send(e, "login", { name: "ada", pass: PASS })).status, 200);
});

test("a sign-in ends after 30 days", async (t) => {
  const e = env();
  const { token } = await (await send(e, "register", { name: "ada", pass: PASS })).json();
  const later = Date.now() + 31 * 86400_000;
  t.mock.method(Date, "now", () => later);
  assert.equal((await as(e, "GET", token)).status, 401);
});

test("neither the password digits nor the token are stored, and deleting leaves nothing", async () => {
  const e = env();
  const { token } = await (await send(e, "register", { name: "ada", pass: PASS })).json();
  const kept = JSON.stringify([...e.store]);
  assert.ok(!kept.includes(PASS) && !kept.includes(token.split(".")[1]));
  assert.equal((await as(e, "DELETE", token)).status, 200);
  assert.equal(e.store.size, 0);
  assert.equal((await as(e, "GET", token)).status, 401);
});

test("bad input, unknown routes, the rate limit and a missing store are refused", async () => {
  const e = env();
  assert.equal((await send(e, "register", { name: "a", pass: PASS })).status, 400);
  assert.equal((await send(e, "register", { name: "ada", pass: "plain password" })).status, 400);
  assert.equal((await send(e, "nothing", {})).status, 404);
  assert.equal((await send(env({ RATE_LIMITER: { limit: async ({ key }) => ({ success: !key.startsWith("login:") }) } }), "login", { name: "ada", pass: PASS })).status, 429);
  assert.equal((await send(env({ COUNTS: undefined }), "register", { name: "ada", pass: PASS })).status, 503);
});
