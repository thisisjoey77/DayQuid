const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");
const ts = require("typescript");

function createRepository(api) {
  const source = fs.readFileSync(path.join(__dirname, "../lib/repository.ts"), "utf8");
  const code = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText;
  const removed = [];
  const context = {
    exports: {},
    require: (name) => {
      if (name === "./api") return { api };
      throw new Error(`Unexpected import: ${name}`);
    },
    localStorage: { removeItem: (key) => removed.push(key) },
  };
  vm.runInNewContext(code, context);
  return { repository: context.exports.repository, removed };
}

const data = {
  general: [],
  specific: [],
  context: [{ id: "occasion", name: "Date", color: "#000000", bg: "#ffffff" }],
  entries: [{ id: "entry", date: "2026-01-01", amount: 10, general: "category", specific: "tag", context: ["occasion"], note: "" }],
  subscriptions: [{
    id: "subscription",
    general: "",
    specific: "tag",
    context: ["occasion"],
    endsOn: "",
    plans: [{ id: "plan", startsOn: "2026-01-01", amount: 10, cadence: "monthly" }],
  }],
};

test("refuses to load an outdated server response instead of overwriting subscriptions", async () => {
  const { repository } = createRepository(async () => ({
    general: [], specific: [], entries: [],
  }));
  await assert.rejects(repository.load("1", "token"), /does not support subscriptions/);
});

test("refuses to load a server that lacks context support", async () => {
  const { repository } = createRepository(async () => ({
    general: [], specific: [], entries: [], subscriptions: [],
  }));
  await assert.rejects(repository.load("1", "token"), /does not support context tags/);
});

test("refuses to load a server that omits context from individual entries", async () => {
  const { repository } = createRepository(async () => ({
    ...data, entries: [{ id: "entry" }],
  }));
  await assert.rejects(repository.load("1", "token"), /does not support context tags/);
});

test("keeps local data and reports an outdated server that drops subscriptions", async () => {
  const { repository, removed } = createRepository(async () => ({
    general: [], specific: [], entries: [],
  }));
  await assert.rejects(repository.save("1", "token", data), /did not confirm the subscriptions/);
  assert.deepEqual(removed, []);
});

test("rejects a response that changes a subscription plan", async () => {
  const { repository, removed } = createRepository(async () => ({
    ...data,
    subscriptions: [{ ...data.subscriptions[0], plans: [] }],
  }));
  await assert.rejects(repository.save("1", "token", data), /did not confirm the subscriptions/);
  assert.deepEqual(removed, []);
});

test("rejects a response that drops context from an entry", async () => {
  const { repository, removed } = createRepository(async () => ({
    ...data,
    entries: [{ ...data.entries[0], context: [] }],
  }));
  await assert.rejects(repository.save("1", "token", data), /did not confirm the context tags/);
  assert.deepEqual(removed, []);
});

test("accepts a confirmed subscription and removes the migrated local copy", async () => {
  const { repository, removed } = createRepository(async () => data);
  await repository.save("1", "token", data);
  assert.deepEqual(removed, ["account-site:v1:1"]);
});
