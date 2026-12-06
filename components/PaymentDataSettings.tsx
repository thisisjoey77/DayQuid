"use client";

import { useRef, useState } from "react";
import { money } from "@/lib/date";
import { paymentsInRange, type PaymentRange } from "@/lib/paymentDates";
import { useLedger, type Data, type Entry } from "@/lib/store";

import { OptionSelect } from "./OptionSelect";

const filterOptions = [{ id: "payment", label: "Payment date" }, { id: "added", label: "Date added" }];
const rangeOptions = [
  { id: "5", label: "Last 5 minutes" }, { id: "10", label: "Last 10 minutes" },
  { id: "60", label: "Last hour" }, { id: "dates", label: "Choose dates" },
];

export function PaymentDataSettings() {
  const { draft, tag, saving, conflict, saveError, applyReview } = useLedger();
  const [basis, setBasis] = useState<"payment" | "added">("payment");
  const [interval, setInterval] = useState("10");
  const [dates, setDates] = useState({ from: "", to: "" });
  const [preview, setPreview] = useState<{ before: Data; entries: Entry[]; total: number } | null>(null);
  const [deleted, setDeleted] = useState<Entry[]>([]);
  const [message, setMessage] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const busy = saving || !!conflict || !!saveError;
  const recent = basis === "added" && interval !== "dates";

  function review() {
    if (busy) return;
    const range: PaymentRange = recent
      ? { kind: "recent", minutes: Number(interval), now: Date.now() }
      : { kind: basis, ...dates };
    const entries = paymentsInRange(draft.entries, range);
    setPreview({ before: draft, entries, total: entries.reduce((sum, entry) => sum + entry.amount, 0) });
    setMessage("");
    dialog.current?.showModal();
  }

  function remove() {
    if (!preview?.entries.length || busy || preview.before !== draft) return;
    const ids = new Set(preview.entries.map((entry) => entry.id));
    if (!applyReview(draft, { ...draft, entries: draft.entries.filter((entry) => !ids.has(entry.id)) })) {
      dialog.current?.close();
      setMessage("Your calendar changed. Review the payments again.");
      return;
    }
    setDeleted(preview.entries);
    setMessage(`Deleted ${preview.entries.length} ${preview.entries.length === 1 ? "payment" : "payments"}.`);
    dialog.current?.close();
  }

  function undo() {
    if (busy || !deleted.length) return;
    const existing = new Set(draft.entries.map((entry) => entry.id));
    const restore = deleted.filter((entry) => !existing.has(entry.id));
    if (restore.length && !applyReview(draft, { ...draft, entries: [...draft.entries, ...restore] })) {
      setMessage("Your calendar changed. Try undo again.");
      return;
    }
    setDeleted([]);
    setMessage("Payments restored.");
  }

  return (
    <section className="settings-section fade" aria-labelledby="payment-data-title">
      <h2 id="payment-data-title">Payment data</h2>
      <div className="settings-panel payment-data-panel">
        <h3>Delete a range of payments</h3>
        <p className="muted">Choose a range and review the matching payments before deleting them.</p>
        <form onSubmit={(event) => { event.preventDefault(); review(); }}>
          <div className="payment-range-fields">
            <div className="select-field"><span>Filter by</span>
              <OptionSelect label="Filter by" options={filterOptions} value={basis}
                onChange={(value) => setBasis(value === "payment" ? "payment" : "added")} />
            </div>
            {basis === "added" && <div className="select-field"><span>Range</span>
              <OptionSelect label="Range" options={rangeOptions} value={interval} onChange={setInterval} />
            </div>}
            {!recent && <>
              <label>From<input type="date" required value={dates.from} max={dates.to || undefined}
                onChange={(event) => setDates({ ...dates, from: event.target.value })} /></label>
              <label>Through<input type="date" required value={dates.to} min={dates.from || undefined}
                onChange={(event) => setDates({ ...dates, to: event.target.value })} /></label>
            </>}
          </div>
          {basis === "added" && <p className="muted small">Date added is available for new payments. Use payment date to find older entries.</p>}
          <div className="payment-data-actions">
            <button type="submit" className="btn primary" disabled={busy}>Review payments</button>
            {deleted.length > 0 && <button type="button" className="btn" onClick={undo} disabled={busy}>Undo last deletion</button>}
            <span role="status">{saving ? "Saving calendar…" : saveError || conflict ? "Resolve the calendar save issue to continue." : message}</span>
          </div>
        </form>
      </div>

      <dialog className="glass-dialog tag-dialog payment-delete-dialog" ref={dialog} aria-labelledby="payment-delete-title">
        <h2 id="payment-delete-title">Review payments to delete</h2>
        {preview && (preview.entries.length ? <>
          <p><strong>{preview.entries.length} {preview.entries.length === 1 ? "payment" : "payments"}</strong> · {money(preview.total)}</p>
          <ul className="payment-delete-list">
            {preview.entries.slice(0, 8).map((entry) => <li key={entry.id}>
              <span>{tag("specific", entry.specific)?.name || entry.note || "Payment"} <small className="muted">{entry.date}</small></span>
              <strong>{money(entry.amount)}</strong>
            </li>)}
          </ul>
          {preview.entries.length > 8 && <p className="muted small">{preview.entries.length - 8} more payments in this range.</p>}
          {preview.before !== draft && <p role="alert">Your calendar changed. Close this preview and review the range again.</p>}
        </> : <p>No payments match this range.</p>)}
        <div className="tag-dialog-actions">
          <button type="button" className="btn" autoFocus onClick={() => dialog.current?.close()}>{preview?.entries.length ? "Cancel" : "Close"}</button>
          {!!preview?.entries.length && <button type="button" className="btn danger" disabled={busy || preview.before !== draft} onClick={remove}>
            Delete {preview.entries.length} {preview.entries.length === 1 ? "payment" : "payments"}
          </button>}
        </div>
      </dialog>
    </section>
  );
}
