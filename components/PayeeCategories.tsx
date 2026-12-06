"use client";

import { useId, useMemo, useRef, useState, type DragEvent } from "react";
import { flushSync } from "react-dom";
import { money } from "@/lib/date";
import { changeAssignments, groupPayeeCategories, planPayeeCategories } from "@/lib/organization";
import { useLedger, type Data, type Tag } from "@/lib/store";
import { Chip } from "./Chip";
import { LabelPicker } from "./LabelPicker";
import { TagSelect } from "./TagSelect";

type AssignmentPreview = ReturnType<typeof planPayeeCategories> & {
  before: Data; destination: string; destinationName: string;
};

const CARD_PREVIEW_SIZE = 4;

export function PayeeCategories() {
  const { draft, general, saving, saveError, conflict, applyReview } = useLedger();
  const [selected, setSelected] = useState<string[]>([]);
  const [destination, setDestination] = useState<string | null>(null);
  const [preview, setPreview] = useState<AssignmentPreview | null>(null);
  const [undo, setUndo] = useState<{ before: Data; after: Data } | null>(null);
  const [notice, setNotice] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const groupDialog = useRef<HTMLDialogElement>(null);
  const groupTitle = useId();
  const [expanded, setExpanded] = useState<{ name: string; payees: Tag[]; readOnly: boolean } | null>(null);
  const [dragging, setDragging] = useState<{ id: string; source?: string } | null>(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const [arrival, setArrival] = useState<{ id: string; target: string } | null>(null);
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
  const destinationPicker = <TagSelect value={destination} onChange={setDestination} tags={general}
    label="Destination category" placeholder="Choose a category" emptyLabel="Uncategorized" />;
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

  function applyAssignment(assignment: AssignmentPreview) {
    const { before, destination, entries, subscriptions } = assignment;
    if (busy || draft !== before || (!entries.length && !subscriptions.length)) return false;
    const after = changeAssignments(before, "specific", "", destination,
      new Set(entries.map((entry) => entry.id)),
      new Set(subscriptions.map((entry) => entry.id)), true, false);
    if (!applyReview(before, after)) {
      setNotice("Your calendar changed. Try the assignment again.");
      return false;
    }
    setUndo({ before, after });
    setNotice(`Categories updated for ${countChanges(assignment)}.`);
    return true;
  }

  function assign() {
    if (!preview || !applyAssignment(preview)) return;
    setSelected([]);
    setArrival(null);
    dialog.current?.close();
    groupDialog.current?.close();
  }

  function endDrag() {
    setDragging(null);
    setDropTarget(null);
  }

  function dropPayee(event: DragEvent, target: string | undefined, name: string) {
    if (!dragging || target === undefined || dragging.source === target || busy) return;
    event.preventDefault();
    endDrag();
    const changes = planPayeeCategories(draft, [dragging.id], target);
    if (applyAssignment({ ...changes, before: draft, destination: target, destinationName: name })) {
      setSelected((current) => current.filter((id) => id !== dragging.id));
      setArrival({ id: dragging.id, target });
    }
  }

  function restore() {
    if (!undo || busy || undo.after !== draft || !applyReview(draft, { ...undo.before })) return;
    setUndo(null);
    setArrival(null);
    setNotice("Category changes undone.");
  }

  function payeeButton(payee: Tag, onBoard: boolean, source?: string) {
    const draggable = onBoard && !busy;
    return (
      <button type="button" key={payee.id} title={payee.name} aria-pressed={selected.includes(payee.id)}
        draggable={draggable}
        data-dragging={(onBoard && dragging?.id === payee.id) || undefined}
        onDragStart={draggable ? (event) => {
          event.dataTransfer.effectAllowed = "move";
          event.dataTransfer.setData("text/plain", payee.name);
          setDragging({ id: payee.id, source });
        } : undefined}
        onDragEnd={onBoard ? endDrag : undefined}
        onClick={() => toggle(payee.id)}><Chip tag={payee} /></button>
    );
  }

  function card(name: string, payees: Tag[], headingTag?: Tag, target?: string, readOnly = false) {
    const canDrop = !!dragging && !busy && target !== undefined && target !== dragging.source;
    const incoming = arrival && arrival.target === target && payees.find((payee) => payee.id === arrival.id);
    const shown = incoming ? [incoming, ...payees.filter((payee) => payee !== incoming)] : payees;
    return (
      <article className="payee-category-card" key={headingTag ? `category:${headingTag.id}` : name}
        data-destination={target !== undefined && destination === target ? true : undefined}
        data-drop-target={(canDrop && dropTarget === target) || undefined}
        onDragOver={canDrop ? (event) => {
          event.preventDefault();
          event.dataTransfer.dropEffect = "move";
          setDropTarget(target);
        } : undefined}
        onDragLeave={canDrop ? (event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDropTarget(null);
        } : undefined}
        onDrop={canDrop ? (event) => dropPayee(event, target, name) : undefined}>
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
        <div className="payee-category-chips">
          {shown.slice(0, CARD_PREVIEW_SIZE).map((payee) =>
            readOnly ? <Chip key={payee.id} tag={payee} /> : payeeButton(payee, true, target))}
        </div>
        {payees.length > CARD_PREVIEW_SIZE && <button type="button" className="link payee-category-more"
          aria-label={`Show all ${payees.length} payees in ${name}`} aria-haspopup="dialog" onClick={() => {
            flushSync(() => setExpanded({ name, payees, readOnly }));
            groupDialog.current?.showModal();
          }}>
          Show more ({payees.length - CARD_PREVIEW_SIZE})
          <svg width="9" height="6" viewBox="0 0 10 6" fill="none" aria-hidden="true">
            <path d="m1 1 4 4 4-4" stroke="currentColor" strokeWidth="1.4" />
          </svg>
        </button>}
      </article>
    );
  }

  return <section className="payee-category-layout" aria-label="Payee categories">
    <div className="payee-category-controls settings-panel">
      <div className="payee-category-fields">
        <LabelPicker label="Search payees to assign" placeholder="Search payees" tags={usable} value={selected} onChange={setSelected} />
        {destinationPicker}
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
      {unused.length > 0 && card("No activity yet", unused, undefined, undefined, true)}
    </div>
    <dialog ref={groupDialog} className="glass-dialog tag-dialog payee-group-dialog" aria-labelledby={groupTitle}>
      {expanded && <>
        <header className="panel-heading">
          <h2 id={groupTitle}>{expanded.name}</h2>
          <button className="btn panel-close" type="button" aria-label="Close payees" autoFocus
            onClick={() => groupDialog.current?.close()}>×</button>
        </header>
        <div className="payee-category-chips payee-group-list" aria-label="Payees in this group">
          {expanded.payees.map((payee) => expanded.readOnly
            ? <Chip key={payee.id} tag={payee} />
            : payeeButton(payee, false))}
        </div>
        {!expanded.readOnly && <>
          <p className="muted small" role="status">{selectedPayees.length} selected</p>
          <div className="payee-category-fields">
            {destinationPicker}
            <button className="btn primary" type="button" onClick={review} disabled={!canReview}>Review assignment</button>
          </div>
        </>}
      </>}
    </dialog>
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
