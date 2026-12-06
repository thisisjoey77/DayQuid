import { isTechDiningPandaPurchase, suggestImportPayee } from "./importPayees";
import { createPaymentId } from "./paymentDates";
import { resolvePayee, type PayeeChoice } from "./payees";
import type { Data, Entry } from "./store";

export const MAX_CSV_BYTES = 512 * 1024;

type Purchase = { line: number; date: string; cents: number; merchant: string };
type CsvRecord = { line: number; fields: string[] };

export type ReviewPayment = Purchase & {
  selected: boolean;
  possibleDuplicates: Entry[];
  repeated: boolean;
  payee: PayeeChoice;
  merchantGroup: string;
  payeeEdited?: boolean;
  category: string;
  categoryEdited?: boolean;
  context: string[];
};

function csvRecords(source: string): CsvRecord[] {
  const records: CsvRecord[] = [];
  let fields: string[] = [];
  let field = "";
  let quoted = false;
  let closed = false;
  let line = 1;
  let recordLine = line;
  const input = source.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");

  function finishField() {
    fields.push(field);
    field = "";
    closed = false;
  }

  function finishRecord() {
    finishField();
    if (fields.some((value) => value.trim())) records.push({ line: recordLine, fields });
    fields = [];
    if (records.length > 501) throw new Error("Choose a CSV with up to 500 transaction rows.");
  }

  for (let index = 0; index < input.length; index++) {
    const char = input[index];
    if (quoted) {
      if (char === '"' && input[index + 1] === '"') {
        field += '"';
        index++;
      } else if (char === '"') {
        quoted = false;
        closed = true;
      } else {
        field += char;
        if (char === "\n") line++;
      }
    } else if (char === ",") {
      finishField();
    } else if (char === "\n") {
      finishRecord();
      recordLine = ++line;
    } else if (closed || (char === '"' && field)) {
      throw new Error(`Invalid CSV quoting on line ${line}.`);
    } else if (char === '"') {
      quoted = true;
    } else {
      field += char;
    }
  }
  if (quoted) throw new Error(`Unclosed CSV quote on line ${recordLine}.`);
  finishRecord();
  return records;
}

function purchaseDate(value: string): string | null {
  const match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(value);
  if (!match) return null;
  const [, month, day, year] = match;
  const iso = `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
  const date = new Date(iso);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === iso ? iso : null;
}

function purchaseCents(value: string): number | null {
  const match = /^-(\d+)(?:\.(\d{1,2}))?$/.exec(value);
  if (!match) return null;
  const [, dollars, fraction = ""] = match;
  const cents = Number(dollars) * 100 + Number(fraction.padEnd(2, "0"));
  return Number.isSafeInteger(cents) && cents > 0 && Math.round(cents / 100 * 100) === cents ? cents : null;
}

export function parseChaseCsv(source: string) {
  const [header, ...records] = csvRecords(source);
  const names = header?.fields.map((field) => field.trim().toLowerCase()) ?? [];
  while (names.length && names.at(-1) === "") names.pop();

  const hasColumns = (required: string[]) => required.every((name) => names.includes(name));
  const creditCard = hasColumns(["transaction date", "post date", "category"]);
  const checking = hasColumns(["details", "posting date", "balance", "check or slip #"]);
  if (creditCard === checking || new Set(names).size !== names.length || names.includes("") ||
      !hasColumns(["description", "type", "amount"])) {
    throw new Error("Choose a Chase credit card or checking activity CSV.");
  }

  const dateAt = names.indexOf(creditCard ? "transaction date" : "posting date");
  const detailsAt = names.indexOf("details");
  const merchantAt = names.indexOf("description");
  const typeAt = names.indexOf("type");
  const amountAt = names.indexOf("amount");
  const purchaseType = creditCard ? "sale" : "debit_card";
  const purchases: Purchase[] = [];
  const invalid: number[] = [];
  let skipped = 0;
  for (const { line, fields } of records) {
    if (fields.length < names.length || fields.slice(names.length).some((field) => field.trim()) || !fields[typeAt].trim()) {
      invalid.push(line);
      continue;
    }
    const amount = fields[amountAt].trim();
    const type = fields[typeAt].trim().toLowerCase();
    const details = checking ? fields[detailsAt].trim().toLowerCase() : "";
    const description = fields[merchantAt];
    const diningPurchase = checking && type === "misc_debit" && isTechDiningPandaPurchase(description);
    if ((type !== purchaseType && !diningPurchase) || (checking && (details !== "debit" || /^\d+(?:\.\d{1,2})?$/.test(amount)))) {
      skipped++;
      continue;
    }
    const date = purchaseDate(fields[dateAt].trim());
    const cents = purchaseCents(amount);
    const merchant = description.trim().replace(/\s+/g, " ");
    if (!date || cents === null || !merchant || [...merchant].length > 500) {
      invalid.push(line);
      continue;
    }
    purchases.push({ line, date, cents, merchant });
  }
  return { purchases, skipped, invalid };
}

const merchantKey = (value: string) => value.trim().toLowerCase();
const paymentKey = (date: string, cents: number) => `${date}:${cents}`;

export function importCategorySuggestions(ledger: Data) {
  const activeCategories = new Set(ledger.general.filter((tag) => !tag.archived).map((tag) => tag.id));
  const categories = new Map<string, string>();
  for (const { specific, general } of ledger.entries) {
    if (!specific || !activeCategories.has(general)) continue;
    const previous = categories.get(specific);
    categories.set(specific, previous === undefined || previous === general ? general : "");
  }
  return categories;
}

export function reviewPurchases(purchases: Purchase[], ledger: Data) {
  const seen = new Set<string>();
  const existing = new Map<string, Entry[]>();
  const categories = importCategorySuggestions(ledger);
  for (const entry of ledger.entries) {
    const key = paymentKey(entry.date, Math.round(entry.amount * 100));
    const matches = existing.get(key);
    if (matches) matches.push(entry);
    else existing.set(key, [entry]);
  }

  return purchases.map((purchase): ReviewPayment => {
    const { date, cents, merchant } = purchase;
    const key = paymentKey(date, cents);
    const rowKey = `${key}:${merchantKey(merchant)}`;
    const possibleDuplicates = existing.get(key) ?? [];
    const repeated = seen.has(rowKey);
    seen.add(rowKey);
    const { group, payee } = suggestImportPayee(merchant, ledger.specific);

    return {
      ...purchase,
      selected: !possibleDuplicates.length && !repeated,
      possibleDuplicates,
      repeated,
      payee,
      merchantGroup: group,
      category: categories.get(payee.id) ?? "",
      context: [],
    };
  });
}

export function editImportPayee(
  row: ReviewPayment, payee: PayeeChoice, categories: ReadonlyMap<string, string>, individual: boolean,
): ReviewPayment {
  return {
    ...row,
    payee,
    payeeEdited: individual,
    category: row.categoryEdited ? row.category : (categories.get(payee.id) ?? ""),
  };
}

export function canApplyImportPayee(source: ReviewPayment, target: ReviewPayment) {
  return source.payeeEdited && !target.payeeEdited && source.line !== target.line &&
    source.merchantGroup === target.merchantGroup &&
    (source.payee.id !== target.payee.id || source.payee.text !== target.payee.text);
}

export function prepareImport(ledger: Data, selected: ReviewPayment[]) {
  if (ledger.entries.length + selected.length > 50_000) {
    throw new Error("This batch would exceed the calendar’s 50,000-payment limit. Select fewer payments.");
  }

  const specific = [...ledger.specific];
  const addedAt = Date.now();
  const entries = selected.map((row): Entry => {
    let result;
    try {
      result = resolvePayee(specific, row.payee);
    } catch (error) {
      throw new Error(`CSV line ${row.line} (${row.merchant}): ${(error as Error).message}`);
    }
    if (result.created) specific.push(result.created);
    return {
      id: createPaymentId(addedAt),
      date: row.date,
      amount: row.cents / 100,
      note: row.merchant,
      general: row.category,
      specific: result.id,
      context: row.context,
    };
  });

  return { entries, draft: { ...ledger, specific, entries: [...ledger.entries, ...entries] } };
}

export function undoImport(ledger: Data, imported: Entry[]) {
  const originals = new Map(imported.map((entry) => [entry.id, entry]));
  let removed = 0;
  let edited = 0;
  const entries = ledger.entries.filter((entry) => {
    const original = originals.get(entry.id);
    if (!original) return true;
    const unchanged = entry.date === original.date && entry.amount === original.amount &&
      entry.note === original.note && entry.general === original.general && entry.specific === original.specific &&
      entry.context.length === original.context.length && entry.context.every((id, index) => id === original.context[index]);
    if (unchanged) removed++;
    else edited++;
    return !unchanged;
  });
  return { removed, edited, draft: { ...ledger, entries } };
}
