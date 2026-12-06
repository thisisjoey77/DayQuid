const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const ts = require("typescript");
const vm = require("node:vm");
const context = { exports: {} };
const source = fs.readFileSync(require.resolve("../lib/organization.ts"), "utf8");
vm.runInNewContext(ts.transpileModule(source, {compilerOptions:{ module:ts.ModuleKind.CommonJS, target:ts.ScriptTarget.ES2020 }}).outputText, context);
const {categoryLabels, changeAssignments} = context.exports;

test("a nested category inherits display colors without changing stored colors or IDs", () => {
  const root = {id:"food",name:"Food",bg:"#ffeecc",color:"#222222"};
  const child = {id:"cafe",name:"Cafe",parent:"food",bg:"#ffffff",color:"#aaaaaa"};
  const [,display] = categoryLabels([root,child]);
  assert.equal(display.name,"Food / Cafe");
  assert.equal(display.bg,root.bg);
  assert.equal(display.id,child.id);
  assert.equal(child.bg,"#ffffff");
});

test("review edits only selected payments and subscriptions and preserves original assignments for undo", () => {
  const first = {id:"a",specific:"shop",general:"old",amount:5,context:["a","b"]};
  const second = {...first,id:"b"};
  const sub = {...first,id:"s",plans:[{amount:20}]};
  const original = {entries:[first,second],subscriptions:[sub]};
  const result = changeAssignments(original,"specific","shop","food",new Set(["a"]),new Set(["s"]),true,true);
  assert.equal(first.general,"old");
  assert.equal(result.entries[0].general,"food");
  assert.equal(result.entries[0].specific,"");
  assert.equal(result.entries[1],second);
  assert.equal(result.subscriptions[0].plans,sub.plans);
  const merged = changeAssignments(original,"context","a","b",new Set(["a"]),new Set(),false,false);
  assert.equal(merged.entries[0].context.join(","),"b");
});
