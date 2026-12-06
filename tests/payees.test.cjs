const assert = require("node:assert/strict");
const fs = require("node:fs");
const test = require("node:test");
const vm = require("node:vm");
const ts = require("typescript");
const presets = { exports: {} };
vm.runInNewContext(ts.transpileModule(fs.readFileSync(require.resolve("../lib/importPayees.ts"), "utf8"),
  { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, presets);
const context = { exports: {}, crypto: require("node:crypto").webcrypto, require: () => presets.exports };
const source = fs.readFileSync(require.resolve("../lib/payees.ts"), "utf8");
vm.runInNewContext(ts.transpileModule(source, { compilerOptions: {
  module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020,
} }).outputText, context);
const { resolvePayee, rankPayees } = context.exports;
const payee = (id, name) => ({ id, name, color: "#111111", bg: "#ffffff" });

test("blank, one-off, repeated and ambiguous payees", () => {
  assert.equal(resolvePayee([], { text: " " }).id, "");
  const first = resolvePayee([], { text: " Café " });
  assert.equal(first.created.name, "Café");
  assert.equal(resolvePayee([first.created], { text: "CAFÉ" }).id, first.id);
  const sameName = [payee("a", "Cafe"), payee("b", "CAFE")];
  assert.throws(() => resolvePayee(sameName, { text: "Cafe" }), /Select one/);
  assert.equal(resolvePayee(sameName, { id: "b", text: "" }).id, "b");
  assert.equal(resolvePayee([], { id: "legacy-missing", text: "" }).id, "legacy-missing");
});

test("directory limits preserve the ability to select an existing payee or clear the field", () => {
  const full = Array.from({ length: 500 }, (_, i) => payee(String(i), "Shop " + i));
  assert.throws(() => resolvePayee(full, { text: "New" }), /500/);
  assert.throws(() => resolvePayee([], { text: "x".repeat(51) }), /50 characters/);
  assert.equal(resolvePayee(full, { text: "Shop 499" }).id, "499");
  assert.equal(resolvePayee(full, { text: "" }).id, "");
});

test("quick access favors frequent payees with recency as a tiebreaker", () => {
  const tags = ["a", "b", "c"].map((id) => payee(id, id));
  const entries = ["b", "c", "b", "a"].map((specific, i) => ({ specific, date: "2026-01-0" + (i + 1) }));
  assert.equal(rankPayees(tags, entries).map((tag) => tag.id).join(","), "b,a,c");
});

test("a recognized payee gets its default palette only when created", () => {
  const result = resolvePayee([], { text: "Target" });
  assert.equal(result.created.bg, "#B3182B");
  assert.equal(result.created.color, "#FFFFFF");
  const existing = { ...result.created, bg: "#000000" };
  assert.equal(resolvePayee([existing], { text: "TARGET" }).id, existing.id);
  assert.equal(resolvePayee([existing], { text: "TARGET" }).created, undefined);
});
