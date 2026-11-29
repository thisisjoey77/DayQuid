const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");
const ts = require("typescript");

const source = fs.readFileSync(path.join(__dirname, "../lib/migrate.ts"), "utf8");
const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
const context = { exports: {} };
vm.runInNewContext(code, context);

test("migrates legacy payments and subscriptions without changing their labels", () => {
  const old = {
    general: [{ id: "date", name: "Date" }],
    specific: [{ id: "gift", name: "Gift" }],
    entries: [{ id: "e", general: "date", specific: "gift", amount: 10 }],
    subscriptions: [{ id: "s", specific: "gift", plans: [] }],
  };
  const migrated = context.exports.migrateData(old);
  assert.equal(migrated.entries[0].general, "date");
  assert.equal(migrated.entries[0].specific, "gift");
  assert.equal(migrated.subscriptions[0].specific, "gift");
  assert.equal(migrated.subscriptions[0].general, "");
  assert.equal(JSON.stringify(migrated.context), "[]");
  assert.equal(JSON.stringify(migrated.entries[0].context), "[]");
  assert.equal(JSON.stringify(migrated.subscriptions[0].context), "[]");
});

test("retains existing context on a subsequent load", () => {
  const data = {
    general: [], specific: [], context: [{ id: "trip" }],
    entries: [{ id: "e", context: ["trip"] }],
    subscriptions: [{ id: "s", general: "travel", context: ["trip"], plans: [] }],
  };
  const migrated = context.exports.migrateData(data);
  assert.equal(JSON.stringify(migrated.entries[0].context), '["trip"]');
  assert.equal(JSON.stringify(migrated.subscriptions[0].context), '["trip"]');
  assert.equal(migrated.subscriptions[0].general, "travel");
});
