const assert = require("node:assert/strict");
const fs = require("node:fs");
const test = require("node:test");
const vm = require("node:vm");
const ts = require("typescript");

function load(name, requireModule) {
  const source = fs.readFileSync(require.resolve(`../lib/${name}.ts`), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  });
  const context = { exports: {}, crypto: require("node:crypto").webcrypto, require: requireModule };
  vm.runInNewContext(outputText, context);
  return context.exports;
}

const payees = load("payees");
const { parseChaseCsv, reviewPurchases, prepareImport, undoImport } = load("paymentImport", (name) => {
  assert.equal(name, "./payees");
  return payees;
});

const header = "Transaction Date,Post Date,Description,Category,Type,Amount,Memo";
const statement = (...rows) => [header, ...rows].join("\r\n");
const sale = (desc, amount = "-5.00", date = "2/28/2026") => `${date},03/01/2026,${desc},Food,Sale,${amount},`;
const tag = (id, name) => ({ id, name, color: "#111111", bg: "#ffffff" });
const payment = (id, amount, specific = "coffee", general = "food", date = "2026-02-28") =>
  ({ id, amount, specific, general, date, note: "", context: [] });
const ledger = {
  specific: [tag("coffee", "Coffee")],
  general: [tag("food", "Food"), tag("work", "Work")],
  context: [tag("trip", "Trip")],
  entries: [payment("manual", 5)],
  subscriptions: [],
};

test("parses quoted descriptions and ignores non-purchases; rejects invalid date, sign, and precision", () => {
  const parsed = parseChaseCsv("\uFEFF" + statement(
    sale('"Cafe, ""North""\nShop"', "-12.30"),
    "03/05/2026,03/06/2026,Payment Thank You,,Payment,200.00,",
    "03/05/2026,03/06/2026,Refund,,Return,7.99,",
    sale("Wrong sign", "3.00"),
    sale("Impossible date", "-12.30", "2/29/2026"),
    sale("Fractional cents", "-1.005"),
  ));
  assert.equal(parsed.skipped, 2);
  assert.equal(String(parsed.invalid), "6,7,8");
  assert.equal(parsed.purchases.length, 1);
  assert.equal(parsed.purchases[0].merchant, 'Cafe, "North" Shop');
  assert.equal(parsed.purchases[0].date, "2026-02-28");
  assert.equal(parsed.purchases[0].cents, 1230);
});

test("unsupported formats and broken CSVs do not produce import rows", () => {
  assert.throws(() => parseChaseCsv("Details,Posting Date,Description,Amount,Type,Balance\nDEBIT,2/2/2026,Cafe,-5,DEBIT,10"), /Chase credit card/);
  assert.throws(() => parseChaseCsv(statement(sale('"Coffee'))), /Unclosed CSV quote/);
  assert.throws(() => parseChaseCsv(statement(...Array(501).fill(sale("Coffee")))), /500 transaction rows/);
});

test("existing and repeated payments are unchecked, repeat payee history suggests only a consistent category", () => {
  const { purchases } = parseChaseCsv(statement(sale("Coffee"), sale("Coffee", "-6.00"), sale("COFFEE", "-6.00")));
  const reviewed = reviewPurchases(purchases, ledger);
  assert.equal(reviewed.map((row) => row.selected).join(","), "false,true,false");
  assert.equal(reviewed[0].possibleDuplicates[0].id, "manual");
  assert.equal(reviewed[2].repeated, true);
  assert.equal(reviewed[1].payee.id, "coffee");
  assert.equal(reviewed[1].category, "food");
  const mixed = { ...ledger, entries: [...ledger.entries, payment("other", 4, "coffee", "work")] };
  assert.equal(reviewPurchases(purchases, mixed)[1].category, "");
});

test("import reuses merchant IDs and undo preserves unrelated or edited entries", () => {
  const { purchases } = parseChaseCsv(statement(sale("Bakery", "-7"), sale("Bakery", "-8")));
  const rows = reviewPurchases(purchases, ledger).map((row) => ({ ...row, category: "food", context: ["trip"] }));
  const batch = prepareImport(ledger, rows);
  assert.equal(ledger.entries.length, 1);
  assert.equal(batch.draft.specific.length, 2);
  assert.equal(batch.entries[0].specific, batch.entries[1].specific);
  assert.equal(batch.entries[0].context[0], "trip");
  assert.equal(reviewPurchases(purchases, batch.draft).some((row) => row.selected), false);
  const withEdit = { ...batch.draft, entries: [ledger.entries[0], batch.entries[0], { ...batch.entries[1], note: "Edited" }] };
  const undone = undoImport(withEdit, batch.entries);
  assert.equal(undone.removed, 1);
  assert.equal(undone.edited, 1);
  assert.equal(undone.draft.entries.map((entry) => entry.id).join(","), `manual,${batch.entries[1].id}`);
  assert.equal(undone.draft.entries[1].note, "Edited");
});
