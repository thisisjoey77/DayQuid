"use client";

import { useId, useMemo, useRef, useState } from "react";
import { useAuth } from "@/lib/auth";
import { merchantPalette } from "@/lib/importPayees";
import { money } from "@/lib/date";
import {
  canApplyImportPayee, editImportPayee, importCategorySuggestions, MAX_CSV_BYTES,
  parseChaseCsv, prepareImport, reviewPurchases, undoImport, type ReviewPayment,
} from "@/lib/paymentImport";
import { useLedger, type Data, type Entry } from "@/lib/store";
import { LabelPicker } from "./LabelPicker";
import { PayeeField } from "./PayeeField";
import { TagSelect } from "./TagSelect";

export function PaymentInboxButton() {
  const { user } = useAuth();
  const beta = process.env.NEXT_PUBLIC_PAYMENT_INBOX_BETA?.split(",").map((value) => value.trim());
  if (!user || (!beta?.includes("all") && !beta?.includes(String(user.id)))) return null;
  return <PaymentInbox />;
}

export function PaymentInbox() {
  const { draft, general, context, tag, saving, saveError, conflict, applyReview } = useLedger();
  const contexts = useMemo(() => context.filter((tag) => !tag.archived), [context]);
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  const categories = useMemo(() => importCategorySuggestions(draft), [draft]);
  const [review, setReview] = useState<{ before: Data; rows: ReviewPayment[]; skipped: number; invalid: number[] } | null>(null);
  const [imported, setImported] = useState<Entry[]>([]);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [reading, setReading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [filename, setFilename] = useState("");

  const stale = !!review && draft !== review.before;
  const blocked = saving || !!saveError || !!conflict;
  const selected = review?.rows.filter((row) => row.selected) ?? [];
  const selectedTotal = selected.reduce((sum, row) => sum + row.cents, 0) / 100;

  async function load(file: File) {
    setReview(null);
    setFilename("");
    setError("");
    setStatus("");
    setReading(true);
    try {
      if (file.size > MAX_CSV_BYTES) throw new Error("Choose a CSV smaller than 512 KB.");
      const { purchases, skipped, invalid } = parseChaseCsv(await file.text());
      setFilename(file.name);
      setReview({ before: draft, rows: reviewPurchases(purchases, draft), skipped, invalid });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not read this CSV.");
    } finally {
      setReading(false);
    }
  }

  function updateRows(update: (row: ReviewPayment) => ReviewPayment) {
    setReview((current) => current && { ...current, rows: current.rows.map(update) });
    setError("");
  }

  function approve() {
    if (!review || !selected.length || stale || blocked) return;
    try {
      const batch = prepareImport(review.before, selected);
      if (!applyReview(review.before, batch.draft)) throw new Error("Your calendar changed. Select the CSV again to continue.");
      setImported(batch.entries);
      setReview(null);
      setFilename("");
      setStatus(`${batch.entries.length} ${batch.entries.length === 1 ? "payment" : "payments"} added to your calendar.`);
      setError("");
    } catch (cause) {
      setError((cause as Error).message);
    }
  }

  function undo() {
    if (blocked || !imported.length) return;
    const batch = undoImport(draft, imported);
    if (batch.removed && !applyReview(draft, batch.draft)) {
      setError("Your calendar changed. Try undo again.");
      return;
    }
    setImported([]);
    setStatus(`${batch.removed} imported payments removed.${batch.edited ? ` Kept ${batch.edited} edited payments.` : ""}`);
    setError("");
  }

  return <>
    <button type="button" className="btn inbox-trigger" onClick={() => dialog.current?.showModal()}>
      <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.5"
        strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M10 13V3M6 7l4-4 4 4M4 12v4h12v-4" /></svg>
      Import CSV
    </button>
    <dialog ref={dialog} aria-labelledby={title} className="glass-dialog tag-dialog payment-inbox">
      <header className="panel-heading">
        <h2 id={title}>Payment Inbox</h2>
        <button type="button" className="btn panel-close" aria-label="Close Payment Inbox" onClick={() => dialog.current?.close()}>×</button>
      </header>
      <p className="muted">Review purchases from a Chase credit card or checking export.</p>
      <label className="inbox-drop" data-dragging={dragging || undefined} aria-disabled={reading || blocked}
        onDragOver={(event) => {
          event.preventDefault();
          event.dataTransfer.dropEffect = reading || blocked ? "none" : "copy";
          if (!reading && !blocked) setDragging(true);
        }}
        onDragLeave={(event) => {
          if (!(event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget))) setDragging(false);
        }}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          if (reading || blocked) return;
          const { files } = event.dataTransfer;
          if (files.length === 1) void load(files[0]);
          else if (files.length > 1) setError("Choose one CSV at a time.");
        }}>
        <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.5"
          strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 16V4m-4 4 4-4 4 4M5 14v6h14v-6" /></svg>
        <span><strong>{filename || "Choose a CSV"}</strong><small className="muted">{filename ? "Choose or drop another CSV" : "Or drag and drop it here"}</small></span>
        <input type="file" aria-label="Choose a Chase activity CSV" accept=".csv,text/csv" disabled={reading || blocked}
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = "";
            if (file) void load(file);
          }} />
      </label>
      {conflict || saveError ? <p role="alert">Close the inbox to resolve the calendar save issue before continuing.</p> :
        saving ? <p role="status">Saving calendar…</p> : status && <p role="status">{status}</p>}
      {error && <p className="err" role="alert">{error}</p>}
      {reading && <p role="status">Reading purchases…</p>}
      {stale && <p className="err" role="alert">Your calendar changed. Choose the CSV again to refresh the review.</p>}
      {review && <>
        {review.skipped > 0 && <p className="muted">{review.skipped} rows skipped, such as credits, transfers, and card payments.</p>}
        {review.invalid.length > 0 && <p className="err">
          {review.invalid.length} invalid {review.invalid.length === 1 ? "row was" : "rows were"} skipped.
          {" "}CSV lines {review.invalid.slice(0, 8).join(", ")}{review.invalid.length > 8 ? ", …" : ""}.
        </p>}
        {review.rows.length === 0 ? <p>No supported purchases found.</p> : <>
          <section className="inbox-batch" aria-label="Assign labels to selected payments">
            <strong>Label selected payments</strong>
            <TagSelect value="" tags={general} label="Category for selected payments" placeholder="Set category"
              onChange={(category) => updateRows((row) => row.selected ? { ...row, category, categoryEdited: true } : row)} />
            <LabelPicker label="Tags for selected payments" placeholder="Add tags" tags={contexts} value={[]}
              onChange={(ids) => updateRows((row) => row.selected ? { ...row, context: [...new Set([...row.context, ...ids])] } : row)} closeOnPick />
          </section>
          <ul className="inbox-payments">
            {review.rows.map((row) => {
              const savedPayee = tag("specific", row.payee.id);
              const payeeName = savedPayee?.name || row.payee.text.trim();
              const palette = savedPayee || merchantPalette(payeeName);
              const similarCount = row.payeeEdited ? review.rows.filter((payment) => canApplyImportPayee(row, payment)).length : 0;
              return <li key={row.line}>
                <label className="inbox-payment-heading">
                  <input type="checkbox" checked={row.selected}
                    onChange={(event) => {
                      const checked = event.target.checked;
                      updateRows((payment) => payment.line === row.line ? { ...payment, selected: checked } : payment);
                    }} />
                  <span><strong className={palette ? "inbox-payee" : undefined}
                    style={palette ? { color: palette.color, backgroundColor: palette.bg } : undefined}>{payeeName || row.merchant}</strong><small className="muted">{row.date} · CSV line {row.line}</small></span>
                  <strong>{money(row.cents / 100)}</strong>
                </label>
                {row.possibleDuplicates.length > 0 && <p className="inbox-match">
                  Possible duplicate. Same date and amount as {row.possibleDuplicates.length === 1
                    ? (tag("specific", row.possibleDuplicates[0].specific)?.name || row.possibleDuplicates[0].note || "a calendar payment")
                    : `${row.possibleDuplicates.length} calendar payments`}.
                </p>}
                {row.repeated && <p className="inbox-match">Another row in this file has the same date, amount, and description.</p>}
                <div className="inbox-labels">
                  <TagSelect value={row.category} tags={general} label={`Category for CSV line ${row.line}`} placeholder="Category"
                    onChange={(category) => updateRows((payment) => payment.line === row.line ? { ...payment, category, categoryEdited: true } : payment)} />
                  <LabelPicker label={`Tags for CSV line ${row.line}`} placeholder="Tags" tags={contexts} value={row.context}
                    onChange={(ids) => updateRows((payment) => payment.line === row.line ? { ...payment, context: ids } : payment)} closeOnPick />
                  <details>
                    <summary>{payeeName ? "Edit payee" : "Set payee"}</summary>
                    {payeeName && payeeName !== row.merchant &&
                      <p className="inbox-bank-description muted small">Bank description <span>{row.merchant}</span></p>}
                    {similarCount > 0 && <button type="button" className="btn inbox-apply-payee" onClick={() => {
                      updateRows((payment) => canApplyImportPayee(row, payment)
                        ? editImportPayee(payment, row.payee, categories, false) : payment);
                    }}>
                      Apply to {similarCount} similar {similarCount === 1 ? "payment" : "payments"}
                    </button>}
                    <PayeeField value={row.payee}
                      onChange={(payee) => updateRows((payment) => payment.line === row.line
                        ? editImportPayee(payment, payee, categories, true) : payment)} />
                  </details>
                </div>
              </li>;
            })}
          </ul>
          <footer className="inbox-actions inbox-review-footer">
            <span aria-live="polite">{selected.length} selected · {money(selectedTotal)}</span>
            <button type="button" className="btn primary" disabled={blocked || stale || !selected.length} onClick={approve}>
              Add selected payments
            </button>
          </footer>
        </>}
      </>}
      {imported.length > 0 && <div className="inbox-actions">
        <span className="muted">Undo is available on this page for the last import.</span>
        <button type="button" className="btn" disabled={blocked} onClick={undo}>Undo last import</button>
      </div>}
    </dialog>
  </>;
}
