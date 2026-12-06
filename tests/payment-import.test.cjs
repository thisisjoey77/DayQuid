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

const importPayees = load("importPayees");
const dates = load("date");
const paymentDates = load("paymentDates", () => dates);
const payees = load("payees", () => importPayees);
const {
  canApplyImportPayee, editImportPayee, importCategorySuggestions,
  parseChaseCsv, reviewPurchases, prepareImport, undoImport,
} = load("paymentImport", (name) => {
  const modules = { "./payees": payees, "./importPayees": importPayees, "./paymentDates": paymentDates };
  assert.ok(modules[name], name);
  return modules[name];
});

test("payment ranges distinguish calendar dates from time added and omit legacy IDs only for date added", () => {
  const { createPaymentId, paymentAddedAt, paymentsInRange } = paymentDates;
  const now = new Date(2026, 11, 16, 15, 30).getTime();
  const recent = { id: createPaymentId(now - 5 * 60_000), date: "2026-12-01" };
  const old = { id: createPaymentId(now - 5 * 60_000 - 1), date: "2026-12-15" };
  const future = { id: createPaymentId(now + 1), date: "2026-12-16" };
  const legacy = { id: require("node:crypto").randomUUID(), date: "2026-12-10" };
  const entries = [recent, old, future, legacy];

  assert.ok(recent.id.length <= 64);
  assert.equal(paymentAddedAt(recent.id), now - 5 * 60_000);
  assert.equal(paymentAddedAt(legacy.id), null);
  assert.equal(paymentsInRange(entries, { kind: "recent", now, minutes: 5 }).map((item) => item.id).join(), recent.id);
  assert.equal(paymentsInRange(entries, { kind: "added", from: "2026-12-16", to: "2026-12-16" }).length, 3);
  assert.equal(paymentsInRange(entries, { kind: "payment", from: "2026-12-01", to: "2026-12-15" }).length, 3);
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

test("Chase checking accepts empty trailing fields and imports only debit-card purchases", () => {
  const checking = [
    "Details,Posting Date,Description,Amount,Type,Balance,Check or Slip #",
    'DEBIT,12/02/2026,"Market, West",-8.25,DEBIT_CARD,121.75,,',
    "DEBIT,12/03/2026,Store Refund,8.25,DEBIT_CARD,130.00,,",
    "CREDIT,12/03/2026,Card Credit,5.00,DEBIT_CARD,135.00,,",
    "DEBIT,12/04/2026,Transfer,-15.00,QUICKPAY_DEBIT,120.00,,",
    "CREDIT,12/05/2026,Deposit,20.00,DEPOSIT,140.00,,",
    "DEBIT,12/06/2026,Bakery,-6.00,DEBIT_CARD,134.00,",
    "DEBIT,12/07/2026,Extra Data,-2.00,DEBIT_CARD,132.00,,unexpected",
    "DEBIT,12/08/2026,Bad Amount,-1.005,DEBIT_CARD,130.995,,",
  ];
  const parsed = parseChaseCsv(checking.join("\r\n"));
  assert.equal(parsed.skipped, 4);
  assert.equal(String(parsed.invalid), "8,9");
  assert.equal(parsed.purchases.map((row) => row.merchant).join("|"), "Market, West|Bakery");
  assert.equal(parsed.purchases[0].date, "2026-12-02");
  assert.equal(parsed.purchases[0].cents, 825);
  checking[0] += ",";
  assert.equal(parseChaseCsv(checking.join("\r\n")).purchases.length, 2);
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

test("suggests recognizable payees and reuses an existing spelling and consistent category", () => {
  const descriptions = [
    "BEST BUY 10000001 ANYTOWN",
    "TARGET T-1234",
    "MICRO ELECTRONIC 4321",
    "LIME*2 RIDES TEST LI.ME",
    "MARTA TAP TERMINAL",
    "SQ *KURA REVOLVING SUSH",
  ];
  const account = { ...ledger, specific: [tag("micro", "MicroCenter")], entries: [payment("m", 9, "micro")] };
  const { purchases } = parseChaseCsv(statement(...descriptions.map((description) => sale(description, "-6"))));
  const rows = reviewPurchases(purchases, account);
  assert.equal(rows.map((row) => row.payee.text || row.payee.id).join("|"),
    "Best Buy|Target|micro|Lime|MARTA|Kura Revolving Sushi");
  assert.equal(rows[2].category, "food");
  assert.equal(account.specific.length, 1);
  const approved = prepareImport(account, [rows[2]]);
  assert.equal(approved.entries[0].specific, "micro");
  assert.equal(approved.entries[0].note, descriptions[2]);
  assert.equal(approved.draft.specific.length, 1);
});

test("maps common retailers and Georgia Tech merchants with processor prefixes", () => {
  const cases = [
    ["CVS/PHARMACY #1234", "CVS"],
    ["TRIP.COM 000-0000000", "Trip.com"],
    ["AMZN MKTP US*TEST01", "Amazon"],
    ["AMAZON PRIME*TEST02", "Amazon"],
    ["AMAZON.COM*TEST03", "Amazon"],
    ["TARGET T-1234", "Target"],
    ["TARGET.COM*TEST04", "Target"],
    ["STARBUCKS STORE 1234", "Starbucks"],
    ["CHICK-FIL-A #1234", "Chick-fil-A"],
    ["POS DEBIT TECH DINING - PANDA EXP", "Panda Express"],
    ["PANDA EXPRESS #1234", "Panda Express"],
    ["TECH DINING - BLUE DONKEY", "Blue Donkey"],
    ["GT BLUE DONKEY COFFEE", "Blue Donkey"],
    ["SQ *SIDEWAYS CAFÉ", "Blue Donkey"],
    ["TIN DRUM GA TECH", "Tin Drum"],
    ["TECH DINING - KALDI'S COFFEE", "Kaldi’s Coffee"],
    ["TECH DINING - UNKNOWN COUNTER", "Tech Dining"],
    ["POS DEBIT GA TECH BUZZCARD", "BuzzCard"],
    ["GEORGIA TECH PARKING", "Georgia Tech Parking"],
    ["BARNES & NOBLE AT GEORGIA TECH", "Georgia Tech Bookstore"],
    ["GA TECH BURSAR", "Georgia Tech Bursar"],
    ["TST* GEORGIA TECH HOTEL", "Georgia Tech Hotel"],
    ["SQ *GEORGIA TECH STADIU", "Georgia Tech Stadium"],
    ["GEORGIA TECH CONCESSION", "Georgia Tech Concessions"],
    ["COCA COLA SOUTH METRO A ATLANTA GA\u00a010/15", "Vending"],
    ["COCA COLA SOUTH METRO A ATLANTA GA", "Vending"],
  ];
  const { purchases } = parseChaseCsv(statement(...cases.map(([description]) => sale(description))));
  const rows = reviewPurchases(purchases, ledger);
  for (const [index, [description, expected]] of cases.entries()) {
    assert.equal(rows[index].payee.text, expected, description);
  }
});

test("vending uses the specific statement descriptor and reuses an existing campus vending payee", () => {
  const { purchases } = parseChaseCsv(statement(...[
    "COCA COLA SOUTH METRO A ATLANTA GA",
    "COCA COLA STORE ATLANTA GA",
    "COCA COLA SOUTH METRO A DULUTH GA",
    "TARGET OPTICAL",
    "AMAZON WEB SERVICES",
    "GEORGIA TECH FEDERAL CREDIT UNION",
    "BLUE DONKEYS GROCERY",
  ].map((description) => sale(description))));
  const rows = reviewPurchases(purchases, { ...ledger, specific: [tag("vending", "Campus Vending")] });
  assert.equal(rows[0].payee.id, "vending");
  assert.ok(rows.slice(1).every(({payee}) => !payee.id && !payee.text));
  assert.equal(prepareImport(ledger, [reviewPurchases(purchases, ledger)[0]]).entries[0].note,
    "COCA COLA SOUTH METRO A ATLANTA GA");
});

test("includes the Tech Dining Panda Express miscellaneous debit and skips unrelated debits and credits", () => {
  const csv = [
    "Details,Posting Date,Description,Amount,Type,Balance,Check or Slip #",
    "DEBIT,12/02/2026,POS DEBIT TECH DINING - PANDA EXP,-8.25,MISC_DEBIT,121.75,,",
    "DEBIT,12/02/2026,TECH DINING TOP UP,-50.00,MISC_DEBIT,71.75,,",
    "DEBIT,12/02/2026,TECH DINING - PANDA HOUSE,-6.00,MISC_DEBIT,65.75,,",
    "DEBIT,12/03/2026,TECH DINING - PANDA EXP,8.25,MISC_DEBIT,80.00,,",
    "CREDIT,12/03/2026,TECH DINING - PANDA EXP,8.25,MISC_DEBIT,88.25,,",
  ].join("\n");
  const { purchases, skipped, invalid } = parseChaseCsv(csv);
  assert.equal(purchases.length, 1);
  assert.equal(skipped, 4);
  assert.equal(invalid.length, 0);
  assert.equal(reviewPurchases(purchases, ledger)[0].payee.text, "Panda Express");
});

test("similar-looking, ambiguous, and archived payees stay unassigned", () => {
  const { purchases } = parseChaseCsv(statement(...[
    "TARGET OPTICAL",
    "LIME FRESH MEXICAN",
    "MARTA'S BAKERY",
    "TARGET T-1234",
    "MICRO ELECTRONIC 4321",
    "COFFEE",
  ].map((description) => sale(description))));
  const account = { ...ledger, specific: [
    ...ledger.specific,
    tag("a", "Micro Center"),
    tag("b", "MicroCenter"),
    { ...tag("retired", "Target"), archived: true },
  ] };
  const reviewed = reviewPurchases(purchases, account);
  assert.equal(reviewed.map((row) => row.payee.id || row.payee.text).join("|"), "|||||coffee");
});

test("batch payee corrections preserve individual payees, explicit categories, context, and selection", () => {
  const { purchases } = parseChaseCsv(statement(...[
    "LIME*1 RIDE",
    "LIME*2 RIDES",
    "LIME*3 RIDES",
    "TARGET T-1234",
  ].map((description, index) => sale(description, String(-8 - index)))));
  const account = { ...ledger, specific: [...ledger.specific, tag("rides", "Local Rides")] };
  const [source, target, customized, unrelated] = reviewPurchases(purchases, account);
  const categories = importCategorySuggestions(account);
  const corrected = editImportPayee(source, { id: "coffee", text: "" }, categories, true);
  assert.equal(corrected.category, "food");
  assert.equal(canApplyImportPayee(corrected, target), true);
  assert.equal(canApplyImportPayee(corrected, unrelated), false);
  assert.equal(canApplyImportPayee(corrected, editImportPayee(customized, { id: "rides", text: "" }, categories, true)), false);

  const applied = editImportPayee({ ...target, category: "", categoryEdited: true, context: ["trip"], selected: false },
    corrected.payee, categories, false);
  assert.equal(applied.payee.id, "coffee");
  assert.equal(applied.category, "");
  assert.equal(applied.context[0], "trip");
  assert.equal(applied.selected, false);
  assert.equal(canApplyImportPayee(corrected, applied), false);
});

test("import reuses merchant IDs and undo preserves unrelated or edited entries", () => {
  const { purchases } = parseChaseCsv(statement(sale("BEST BUY 10000001", "-7"), sale("BESTBUY.COM", "-8")));
  const rows = reviewPurchases(purchases, ledger).map((row) => ({ ...row, category: "food", context: ["trip"] }));
  const batch = prepareImport(ledger, rows);
  assert.equal(ledger.entries.length, 1);
  assert.equal(batch.draft.specific.length, 2);
  assert.equal(batch.entries[0].specific, batch.entries[1].specific);
  assert.ok(paymentDates.paymentAddedAt(batch.entries[0].id));
  assert.equal(paymentDates.paymentAddedAt(batch.entries[0].id), paymentDates.paymentAddedAt(batch.entries[1].id));
  assert.equal(batch.entries[0].context[0], "trip");
  assert.equal(reviewPurchases(purchases, batch.draft).some((row) => row.selected), false);
  const withEdit = { ...batch.draft, entries: [ledger.entries[0], batch.entries[0], { ...batch.entries[1], note: "Edited" }] };
  const undone = undoImport(withEdit, batch.entries);
  assert.equal(undone.removed, 1);
  assert.equal(undone.edited, 1);
  assert.equal(undone.draft.entries.map((entry) => entry.id).join(","), `manual,${batch.entries[1].id}`);
  assert.equal(undone.draft.entries[1].note, "Edited");
});

const { planPayeeCleanup, applyPayeeCleanup } = load("payeeCleanup", (name) => {
  const modules = { "./importPayees": importPayees, "./payees": payees };
  assert.ok(modules[name], name);
  return modules[name];
});

test("cleanup merges reviewed labels into the existing payee and preserves payment and subscription details", () => {
  const existing = { ...tag("lime", "Lime"), bg: "#112233", pinned: true };
  const account = {
    ...ledger,
    specific: [existing, tag("raw", "LIME*2YASW"), tag("unchecked", "LIME*2 RIDES SAMPLE LI.ME"), tag("unrelated", "Lime Fresh Mexican")],
    entries: [
      { ...payment("original", 7, "raw"), note: "Original statement descriptor", context: ["trip"] },
      payment("keep", 8, "unchecked"),
      payment("other", 9, "unrelated"),
    ],
    subscriptions: [{ id: "plan", specific: "raw", general: "work", context: ["trip"], endsOn: "", plans: [{ amount: 7, cadence: "monthly" }] }],
  };
  const groups = planPayeeCleanup(account);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].destination, existing);
  assert.equal(groups[0].sources.map(({ payee }) => payee.id).join(), "raw,unchecked");
  assert.equal(groups[0].sources[0].payments, 1);
  assert.equal(groups[0].sources[0].subscriptions, 1);

  const after = applyPayeeCleanup(account, groups, new Set(["raw"]));
  assert.equal(after.specific.map((payee) => payee.id).join(), "lime,unchecked,unrelated");
  assert.equal(after.specific[0], existing);
  assert.deepEqual({ ...after.entries[0] }, { ...account.entries[0], specific: "lime" });
  assert.deepEqual({ ...after.subscriptions[0] }, { ...account.subscriptions[0], specific: "lime" });
  assert.equal(after.entries[1], account.entries[1]);
  assert.equal(after.entries[2], account.entries[2]);
  assert.equal(account.entries[0].specific, "raw");
});

test("cleanup creates one destination for used aliases and removes unused labels without adding empty payees", () => {
  const account = {
    ...ledger,
    specific: [tag("a", "TARGET T-1234"), tag("b", "TARGET T-4321"), tag("unused", "CVS/PHARMACY #1234")],
    entries: [payment("a", 5, "a"), payment("b", 6, "b")],
  };
  const groups = planPayeeCleanup(account);
  const after = applyPayeeCleanup(account, groups, new Set(["a", "b", "unused"]));
  assert.equal(after.specific.length, 1);
  assert.equal(after.specific[0].name, "Target");
  assert.equal(after.specific[0].bg, "#B3182B");
  assert.equal(after.entries[0].specific, after.specific[0].id);
  assert.equal(after.entries[1].specific, after.specific[0].id);
  assert.equal(planPayeeCleanup(after).length, 0);
});

test("cleanup leaves ambiguous, archived, and custom labels for manual review", () => {
  const account = {
    ...ledger,
    specific: [
      tag("lime", "Lime"), tag("scooters", "Lime Scooters"), tag("lime-raw", "LIME*2YASW"),
      { ...tag("target", "Target"), archived: true }, tag("target-raw", "TARGET T-1234"),
      { ...tag("archived-source", "CVS/PHARMACY #1234"), archived: true },
      tag("custom", "Tin Drum Lunch"),
      tag("dup", "BEST BUY 1234"), tag("dup", "Other Store"),
    ],
  };
  assert.equal(planPayeeCleanup(account).length, 0);
});
