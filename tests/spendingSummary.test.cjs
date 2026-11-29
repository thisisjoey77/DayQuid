const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");
const ts = require("typescript");

const source = fs.readFileSync(path.join(__dirname, "../lib/spendingSummary.ts"), "utf8");
const code = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
const context = { exports: {} };
vm.runInNewContext(code, context);

test("groups each payment once per context, including untagged payments", () => {
  const entries = [
    { amount: 25, context: ["date", "gift", "date"] },
    { amount: 10, context: ["date"] },
    { amount: 50, context: [] },
  ];
  assert.equal(
    JSON.stringify(context.exports.spendingByTag(entries, "context")),
    JSON.stringify([["date", 35], ["gift", 25], ["", 50]]),
  );
});

test("includes scheduled charges and preserves unassigned category totals", () => {
  const entries = [
    { amount: 10, general: "food", specific: "cafe" },
    { amount: 15, general: "", specific: "cafe" },
  ];
  assert.equal(
    JSON.stringify(context.exports.spendingByTag(entries, "general")),
    JSON.stringify([["food", 10], ["", 15]]),
  );
  assert.equal(JSON.stringify(context.exports.spendingByTag(entries, "specific")), JSON.stringify([["cafe", 25]]));
});

test("places missing and unassigned tags after all tagged spending", () => {
  const entries = [
    { amount: 100, general: "" },
    { amount: 200, general: "missing" },
    { amount: 10, general: "food" },
    { amount: 20, general: "travel" },
  ];
  assert.equal(
    JSON.stringify(context.exports.spendingByTag(entries, "general", (id) => ["food", "travel"].includes(id))),
    JSON.stringify([["travel", 20], ["food", 10], ["", 100], ["missing", 200]]),
  );
});
