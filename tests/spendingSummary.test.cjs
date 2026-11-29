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
    { amount: 5, context: [] },
  ];
  assert.equal(
    JSON.stringify(context.exports.spendingByTag(entries, "context")),
    JSON.stringify([["date", 35], ["gift", 25], ["", 5]]),
  );
});

test("includes scheduled charges and preserves unassigned category totals", () => {
  const entries = [
    { amount: 10, general: "food", specific: "cafe" },
    { amount: 15, general: "", specific: "cafe" },
  ];
  assert.equal(
    JSON.stringify(context.exports.spendingByTag(entries, "general")),
    JSON.stringify([["", 15], ["food", 10]]),
  );
  assert.equal(JSON.stringify(context.exports.spendingByTag(entries, "specific")), JSON.stringify([["cafe", 25]]));
});
