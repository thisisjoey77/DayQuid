const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");
const ts = require("typescript");

function openSession(api, storage = new Map()) {
  function loadModule(name) {
    if (name === "./api") return { api };
    const source = fs.readFileSync(path.join(__dirname, "../lib", name + ".ts"), "utf8");
    const code = ts.transpileModule(source, { compilerOptions: {
      module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020,
    } }).outputText;
    const context = { exports: {}, require: loadModule, localStorage: {
      getItem: (key) => storage.get(key) ?? null, removeItem: (key) => storage.delete(key),
    } };
    vm.runInNewContext(code, context);
    return context.exports;
  }
  return loadModule("repository").calendarSession("1", "token");
}

const data = {
  general: [{ id: "category", name: "Date", color: "#442211", bg: "#eeddcc" }],
  specific: [{ id: "tag", name: "Restaurant", color: "#111111", bg: "#eeeeee" }],
  context: [{ id: "occasion", name: "Date", color: "#000000", bg: "#ffffff" }],
  entries: [{ id: "entry", date: "2026-01-01", amount: 10, general: "category", specific: "tag", context: ["occasion"], note: "Dinner" }],
  subscriptions: [{
    id: "subscription", general: "", specific: "tag", context: ["occasion"], endsOn: "2026-04-01",
    plans: [{ id: "plan", startsOn: "2026-01-01", amount: 10, cadence: "monthly" }],
  }],
};
const snap = (data, revision) => ({ version: 2, revision, data });
const key = "account-site:v1:1";

test("a legacy API, a missing version, or an incomplete remote document blocks writes", async () => {
  for (const response of [null, data, snap({ ...data, subscriptions: undefined }, 1),
    snap({ ...data, context: undefined }, 1), snap({ ...data, entries: [{ id: "entry" }] }, 1)]) {
    const session = openSession(async () => response);
    await assert.rejects(session.load());
    await assert.rejects(session.save(data), /before saving/);
  }
});

test("a remote document, including an intentionally empty one, takes priority over browser storage", async () => {
  const storage = new Map([[key, JSON.stringify(data)]]);
  const empty = { general: [], specific: [], context: [], entries: [], subscriptions: [] };
  const session = openSession(async (url, opts) => {
    assert.equal(url, "/me/calendar/v2");
    assert.equal(opts.method, undefined);
    return snap(empty, 1);
  }, storage);
  assert.equal(await session.load(), empty);
  assert.ok(storage.has(key));
});

test("new accounts read once and wait for their first edit", async () => {
  const methods = [];
  const session = openSession(async (url, opts) => {
    methods.push(opts.method || "GET");
    if (!opts.method) return snap(null, 0);
    assert.equal(opts.body.revision, 0);
    return snap(opts.body.data, 1);
  });
  assert.equal(await session.load(), null);
  assert.deepEqual(methods, ["GET"]);
  await session.save(data);
  assert.deepEqual(methods, ["GET", "PUT"]);
});

test("local-only legacy data is normalized, created once and removed only after read-back", async () => {
  const old = structuredClone(data);
  delete old.context;
  delete old.entries[0].context;
  delete old.subscriptions[0].general;
  const storage = new Map([[key, JSON.stringify(old)]]);
  let saved = null;
  let reads = 0;
  const session = openSession(async (url, opts) => {
    assert.ok(storage.has(key));
    if (!opts.method) { reads++; return snap(saved, saved ? 1 : 0); }
    assert.equal(opts.body.revision, 0);
    saved = opts.body.data;
    return snap(saved, 1);
  }, storage);
  await session.load();
  assert.equal(reads, 2);
  assert.equal(saved.entries[0].specific, "tag");
  assert.equal(saved.entries[0].context.length, 0);
  assert.equal(storage.has(key), false);
});

for (const [field, corrupt] of [
  ["subscriptions", (d) => { d.subscriptions = []; }],
  ["subscription plan", (d) => { d.subscriptions[0].plans[0].amount++; }],
  ["context", (d) => { d.entries[0].context = []; }],
  ["amount", (d) => { d.entries[0].amount++; }],
  ["note", (d) => { d.entries[0].note = ""; }],
  ["payee color", (d) => { d.specific[0].bg = "#123456"; }],
]) test("preserves the browser copy if confirmation loses " + field, async () => {
  const storage = new Map([[key, JSON.stringify(data)]]);
  const session = openSession(async (url, opts) => {
    if (!opts.method) return snap(null, 0);
    const altered = structuredClone(opts.body.data);
    corrupt(altered);
    return snap(altered, 1);
  }, storage);
  await assert.rejects(session.load(), /complete calendar/);
  assert.ok(storage.has(key));
});

test("retains the local copy if the committed import differs on read-back", async () => {
  const storage = new Map([[key, JSON.stringify(data)]]);
  let committed = false;
  const session = openSession(async (url, opts) => {
    if (!opts.method) return committed ? snap({ ...data, entries: [] }, 1) : snap(null, 0);
    committed = true;
    return snap(opts.body.data, 1);
  }, storage);
  await assert.rejects(session.load(), /verified/);
  assert.ok(storage.has(key));
});

test("reconciles a lost response before sending later queued edits", async () => {
  let server = snap(null, 0);
  const revisions = [];
  const session = openSession(async (url, opts) => {
    if (!opts.method) return server;
    revisions.push(opts.body.revision);
    server = snap(opts.body.data, opts.body.revision + 1);
    if (server.revision === 1) throw new Error("response lost");
    return server;
  });
  await session.load();
  const a = session.save(data);
  const b = session.save({ ...data, entries: [] });
  await assert.rejects(a, /lost/);
  await b;
  assert.deepEqual(revisions, [0, 1]);
});

test("a stale tab retains its draft and cannot retry over a newer revision", async () => {
  let server = snap(data, 5);
  let writes = 0;
  const session = openSession(async (url, opts) => {
    if (!opts.method) return server;
    writes++;
    throw Object.assign(new Error("conflict"), { status: 409 });
  });
  await session.load();
  server = snap({ ...data, entries: [] }, 6);
  for (let i = 0; i < 2; i++) {
    await assert.rejects(session.save(data), (err) => err.latest === server.data);
  }
  assert.equal(writes, 1);
});
