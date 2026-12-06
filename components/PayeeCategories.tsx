"use client";

import { useId, useMemo, useRef, useState } from "react";
import { money } from "@/lib/date";
import { changeAssignments, groupPayeeCategories, planPayeeCategories } from "@/lib/organization";
import { useLedger, type Data, type Tag } from "@/lib/store";
import { Chip } from "./Chip";
import { LabelPicker } from "./LabelPicker";
import { TagSelect } from "./TagSelect";

type AssignmentPreview = ReturnType<typeof planPayeeCategories> & {
  before: Data; destination: string; destinationName: string;
};

export function PayeeCategories() {
  const { draft, general, saving, saveError, conflict, applyReview } = useLedger();
  const [selected, setSelected] = useState<string[]>([]);
  const [destination, setDestination] = useState<string | null>(null);
  const [preview, setPreview] = useState<AssignmentPreview | null>(null);
  const [undo, setUndo] = useState<{ before: Data; after: Data } | null>(null);
  const [notice, setNotice] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const reviewTitle = useId();
  const { byCategory, mixed, unused } = useMemo(() => groupPayeeCategories(draft), [draft]);
  const active = useMemo(() => draft.specific.filter((tag) => !tag.archived), [draft.specific]);
  const usable = useMemo(() => {
    const inactiveIds = new Set(unused.map((tag) => tag.id));
    return active.filter((tag) => !inactiveIds.has(tag.id));
  }, [active, unused]);
  const selectedPayees = usable.filter((tag) => selected.includes(tag.id));
  const busy = saving || !!saveError || !!conflict;
  const category = general.find((tag) => tag.id === destination && !tag.archived);
  const canReview = selectedPayees.length > 0 && (destination === "" || !!category) && !busy;
  const affectedPayees = useMemo(() => {
    if (!preview) return [];
    const ids = new Set([...preview.entries, ...preview.subscriptions].map((record) => record.specific));
    return preview.before.specific.filter((payee) => ids.has(payee.id));
  }, [preview]);

  function toggle(id: string) {
    setSelected((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
  }

  function review() {
    if (!canReview || destination === null) return;
    const changes = planPayeeCategories(draft, selectedPayees.map((payee) => payee.id), destination);
    setPreview({
      ...changes, before: draft, destination,
      destinationName: category?.name ?? "Uncategorized",
    });
    dialog.current?.showModal();
  }

  function assign() {
    if (!preview || busy || draft !== preview.before) return;
    const after = changeAssignments(preview.before, "specific", "", preview.destination,
      new Set(preview.entries.map((entry) => entry.id)),
      new Set(preview.subscriptions.map((entry) => entry.id)), true, false);
    if (!applyReview(draft, after)) {
      setNotice("Your calendar changed. Review the assignment again.");
      dialog.current?.close();
      return;
    }
    setUndo({ before: draft, after });
    setSelected([]);
    setNotice(`Categories updated for ${countChanges(preview)}.`);
    dialog.current?.close();
  }

  function restore() {
    if (!undo || busy || undo.after !== draft || !applyReview(draft, { ...undo.before })) return;
    setUndo(null);
    setNotice("Category changes undone.");
  }

  function payeeButton(payee: Tag) {
    return (
      <button type="button" key={payee.id} title={payee.name} aria-pressed={selected.includes(payee.id)}
        onClick={() => toggle(payee.id)}><Chip tag={payee} /></button>
    );
  }

  function card(name: string, payees: Tag[], headingTag?: Tag, target?: string) {
    return (
      <article className="payee-category-card" key={headingTag ? `category:${headingTag.id}` : name}
        data-destination={target !== undefined && destination === target ? true : undefined}>
        {target !== undefined ? (
          <button className="payee-category-heading" type="button" aria-pressed={target === destination}
            aria-label={`Choose ${name} as destination`} onClick={() => setDestination(target)}>
            <Chip tag={headingTag} fallback={name} />
            <small className="muted">{payees.length} {payees.length === 1 ? "payee" : "payees"}</small>
          </button>
        ) : (
          <h3 className="payee-category-heading"><Chip tag={headingTag} fallback={name} />
            <small className="muted">{payees.length} {payees.length === 1 ? "payee" : "payees"}</small>
          </h3>
        )}
        {payees.length > 0 && <div className="payee-category-chips">{payees.slice(0, 8).map(payeeButton)}</div>}
        {payees.length > 8 && <details className="payee-category-more">
          <summary>{payees.length - 8} more</summary>
          <div className="payee-category-chips">{payees.slice(8).map(payeeButton)}</div>
        </details>}
      </article>
    );
  }

  return <section className="payee-category-layout" aria-label="Payee categories">
    <div className="payee-category-controls settings-panel">
      <div className="payee-category-fields">
        <LabelPicker label="Search payees to assign" placeholder="Search payees" tags={usable} value={selected} onChange={setSelected} />
        <TagSelect value={destination} onChange={setDestination} tags={general.filter((tag) => !tag.archived)}
          label="Destination category" placeholder="Choose a category" emptyLabel="Uncategorized" />
        <div className="payee-category-actions">
          <button className="btn primary" type="button" onClick={review} disabled={!canReview}>Review assignment</button>
          {undo?.after === draft && <button className="btn" type="button" onClick={restore} disabled={busy}>Undo</button>}
        </div>
      </div>
      {selectedPayees.length > 0 && <div className="payee-category-chips" aria-label="Selected payees">
        {selectedPayees.map((payee) => <button type="button" key={payee.id} aria-label={`Remove ${payee.name} from selection`} onClick={() => toggle(payee.id)}>
          <Chip tag={payee} /><span aria-hidden="true">×</span>
        </button>)}
      </div>}
      <p className="muted small" role="status">
        {saving ? "Saving calendar…" : saveError || conflict ? "Resolve the calendar save issue to continue." : notice}
      </p>
    </div>
    <div className="payee-category-board" aria-label="Categories and their payees">
      {mixed.length > 0 && card("Mixed categories", mixed)}
      {card("Uncategorized", byCategory.get("") ?? [], undefined, "")}
      {general.filter((tag) => !tag.archived || byCategory.has(tag.id)).map((tag) =>
        card(tag.name, byCategory.get(tag.id) ?? [], tag, tag.archived ? undefined : tag.id))}
      {unused.length > 0 && <article className="payee-category-card payee-category-empty">
        <h3 className="payee-category-heading"><Chip fallback="No activity yet" />
          <small className="muted">{unused.length} {unused.length === 1 ? "payee" : "payees"}</small></h3>
        <div className="payee-category-chips">{unused.slice(0, 8).map((tag) => <Chip key={tag.id} tag={tag} />)}</div>
        {unused.length > 8 && <details className="payee-category-more">
          <summary>{unused.length - 8} more</summary>
          <div className="payee-category-chips">{unused.slice(8).map((tag) => <Chip key={tag.id} tag={tag} />)}</div>
        </details>}
      </article>}
    </div>
    <dialog ref={dialog} className="glass-dialog tag-dialog" aria-labelledby={reviewTitle}>
      <h2 id={reviewTitle}>Review category assignment</h2>
      {preview && (preview.entries.length || preview.subscriptions.length ? <>
        <p>Move <strong>{countChanges(preview)}</strong> to <strong>{preview.destinationName}</strong>.
          {preview.entries.length > 0 && ` Payments total ${money(preview.entries.reduce((sum, entry) => sum + entry.amount, 0))}.`}</p>
        <div className="payee-category-chips" aria-label="Payees affected">
          {affectedPayees.slice(0, 12).map((payee) => <Chip key={payee.id} tag={payee} />)}
          {affectedPayees.length > 12 && <small className="muted">and {affectedPayees.length - 12} more</small>}
        </div>
        {preview.subscriptions.length > 0 && <p className="muted small">This updates past and future charges for the affected subscriptions.</p>}
      </> : <p>The selected payees already use {preview.destinationName}.</p>)}
      {preview && draft !== preview.before && <p role="alert">Your calendar changed. Open a new review to continue.</p>}
      <div className="tag-dialog-actions">
        <button className="btn" type="button" autoFocus onClick={() => dialog.current?.close()}>Close</button>
        {!!(preview?.entries.length || preview?.subscriptions.length) &&
          <button className="btn primary" type="button" disabled={busy || preview?.before !== draft} onClick={assign}>Apply category</button>}
      </div>
    </dialog>
  </section>;
}

function countChanges(changes: ReturnType<typeof planPayeeCategories>) {
  return [
    changes.entries.length ? `${changes.entries.length} ${changes.entries.length === 1 ? "payment" : "payments"}` : "",
    changes.subscriptions.length ? `${changes.subscriptions.length} ${changes.subscriptions.length === 1 ? "subscription" : "subscriptions"}` : "",
  ].filter(Boolean).join(" and ");
}
