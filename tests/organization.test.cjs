const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const ts = require("typescript");
const vm = require("node:vm");
const context = { exports: {} };
const source = fs.readFileSync(require.resolve("../lib/organization.ts"), "utf8");
vm.runInNewContext(ts.transpileModule(source, {compilerOptions:{ module:ts.ModuleKind.CommonJS, target:ts.ScriptTarget.ES2020 }}).outputText, context);
const {categoryLabels, changeAssignments, groupPayeeCategories, planPayeeCategories} = context.exports;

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

test("the category board groups payees once and distinguishes mixed, uncategorized, and unused", () => {
  const data = {
    general: [{id:"coffee"}, {id:"dining"}, {id:"archived-category", archived:true}],
    specific: ["shop", "cafe", "cash", "unused", "old-category", "archived"].map((id) => ({ id, archived: id === "archived" })),
    entries: [
      {specific:"shop", general:"dining"}, {specific:"shop", general:"coffee"},
      {specific:"cafe", general:"coffee"}, {specific:"cash", general:"missing-category"},
      {specific:"old-category", general:"archived-category"}, {specific:"archived", general:"coffee"},
    ],
    subscriptions: [{specific:"cafe", general:"coffee"}],
  };
  const groups = groupPayeeCategories(data);
  const ids = (payees) => payees.map((tag) => tag.id).join(",");
  assert.equal(ids(groups.mixed), "shop");
  assert.equal(ids(groups.unused), "unused");
  assert.equal(ids(groups.byCategory.get("")), "cash");
  assert.equal(ids(groups.byCategory.get("coffee")), "cafe");
  assert.equal(ids(groups.byCategory.get("archived-category")), "old-category");
});

test("batch preview counts only changed uses of selected active payees", () => {
  const data = {
    general: [{id:"coffee"}, {id:"archived-category", archived:true}],
    specific: [{id:"shop"}, {id:"cafe"}, {id:"archived", archived:true}],
    entries: [
      {id:"moved", specific:"shop", general:"dining", context:["trip"], amount:20},
      {id:"same", specific:"cafe", general:"coffee"}, {id:"other", specific:"", general:""},
      {id:"archived", specific:"archived", general:""},
    ],
    subscriptions: [{id:"plan", specific:"cafe", general:""}],
  };
  const selected = ["shop", "cafe", "archived", "missing"];
  const plan = planPayeeCategories(data, selected, "coffee");
  assert.equal(plan.entries.map((entry) => entry.id).join(","), "moved");
  assert.equal(plan.subscriptions.map((sub) => sub.id).join(","), "plan");
  const applied = changeAssignments(data, "specific", "", "coffee", new Set(["moved"]), new Set(["plan"]), true, false);
  assert.equal(applied.entries[0].general, "coffee");
  assert.equal(applied.entries[0].specific, "shop");
  assert.equal(applied.entries[0].context, data.entries[0].context);
  assert.equal(applied.entries[2], data.entries[2]);
  assert.equal(planPayeeCategories(data, selected, "archived-category").entries.length, 0);
});
