"use client";

import { useEffect, useRef, useState } from "react";
import { useLedger, type Entry } from "@/lib/store";
import { money } from "@/lib/date";
import { blankPayee } from "@/lib/payees";
import { PayeeField } from "./PayeeField";
import { Chip } from "./Chip";
import { ContextSelect, TagSelect } from "./TagSelect";

type Values = Omit<Entry, "id">;

export function EntryForm({
  defaultDate,
  initial,
  onDone,
}: {
  defaultDate?: string;
  initial?: Entry;
  onDone?: () => void;
}) {
  const { general, specific, entries, context, addEntry, updateEntry } = useLedger();
  const [payee, setPayee] = useState({ id: initial?.specific ?? "", text: "" });
  const [error, setError] = useState("");
  const [choseCategory, setChoseCategory] = useState(!!initial);
  const amountRef = useRef<HTMLInputElement>(null);
  const [v, setV] = useState({
    date: initial?.date ?? defaultDate ?? "",
    amount: initial ? String(initial.amount) : "",
    general: initial?.general ?? "",
    specific: initial?.specific ?? "",
    context: initial?.context ?? [],
    note: initial?.note ?? "",
  });

  useEffect(() => {
    if (!initial && defaultDate) setV((p) => ({ ...p, date: defaultDate }));
  }, [defaultDate, initial]);

  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement>) => setV((p) => ({ ...p, [k]: e.target.value }));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = parseFloat(v.amount);
    if (!v.date || !isFinite(amount) || amount <= 0) return;
    const values: Values = { ...v, amount };
    try {
      if (initial) updateEntry(initial.id, values, payee);
      else addEntry(values, payee);
    } catch (cause) {
      setError((cause as Error).message);
      return;
    }
    setError("");
    if (initial) onDone?.();
    else {
      setV((p) => ({ ...p, amount: "", note: "", general: "", specific: "", context: [] }));
      setPayee(blankPayee);
      setChoseCategory(false);
      amountRef.current?.focus();
    }
  };

  const matchingPayees = payee.id ? [] : specific.filter((tag) => tag.name.trim().toLowerCase() === payee.text.trim().toLowerCase());
  const payeeId = payee.id || (matchingPayees.length === 1 ? matchingPayees[0].id : "");
  const recentCategories = new Set(entries.filter((entry) => payeeId && entry.specific === payeeId)
    .sort((a, b) => b.date.localeCompare(a.date)).map((entry) => entry.general));
  const suggestions = [...recentCategories].map((id) => general.find((tag) => tag.id === id && !tag.archived)).filter((tag) => !!tag).slice(0, 3);

  return (
    <form className={"form" + (initial ? " editing" : "")} onSubmit={submit}>
      <input type="date" value={v.date} onChange={set("date")} aria-label="Date" required />
      <input
        ref={amountRef}
        className="amount"
        type="number"
        inputMode="decimal"
        step="0.01"
        min="0"
        placeholder="Amount"
        value={v.amount}
        onChange={set("amount")}
        aria-label="Amount"
        autoFocus={!initial}
        required
      />
      <TagSelect
        value={v.general}
        onChange={(id) => { setV((p) => ({ ...p, general: id })); setChoseCategory(true); }}
        tags={general}
        placeholder="Category"
        label="Category"
      />
      <PayeeField value={payee} onChange={(next) => { setPayee(next); setError(""); }} />
      <ContextSelect value={v.context} onChange={(ids) => setV((p) => ({ ...p, context: ids }))} tags={context} />
      <input
        className="note"
        placeholder="Note (optional)"
        value={v.note}
        onChange={set("note")}
        aria-label="Note"
      />
      <button className="btn primary" type="submit">{initial ? "Save" : "Add"}</button>
      {initial && (
        <button className="btn" type="button" onClick={onDone}>Cancel</button>
      )}
      {!choseCategory && !v.general && suggestions.length > 0 && <div className="payee-suggestions">
        <small>Previously used categories</small> {suggestions.map((tag) => <button type="button" key={tag.id} className="link"
          onClick={() => { setV((prev) => ({ ...prev, general: tag.id })); setChoseCategory(true); }}>{tag.name}</button>)}
      </div>}
      {error && <p role="alert" className="err">{error}</p>}
    </form>
  );
}

export function EntryRow({ entry, showDate }: { entry: Entry; showDate?: boolean }) {
  const { tag, removeEntry } = useLedger();
  const [editing, setEditing] = useState(false);
  if (editing) return <EntryForm initial={entry} onDone={() => setEditing(false)} />;
  return (
    <div className="row">
      {showDate && <span className="muted date">{entry.date}</span>}
      <span className="amt">{money(entry.amount)}</span>
      <Chip tag={tag("general", entry.general)} fallback="Uncategorized" />
      <Chip tag={tag("specific", entry.specific)} />
      {entry.context.map((id) => <Chip key={id} tag={tag("context", id)} />)}
      <span className="muted grow">{entry.note}</span>
      <span className="actions">
        <button className="link" onClick={() => setEditing(true)}>Edit</button>
        <button className="link" onClick={() => removeEntry(entry.id)}>Delete</button>
      </span>
    </div>
  );
}
