"use client";

import { useMemo, useState } from "react";
import { useLedger, type Data, type Kind } from "@/lib/store";
import { Chip } from "./Chip";
import { ReviewLabels } from "./ReviewLabels";
import { SlidingTabs } from "./SlidingTabs";

function TagList({ kind, title, hint }: { kind: Kind; title: string; hint: string }) {
  const { draft, general, addTag, updateTag, applyReview } = useLedger();
  const tags = draft[kind];
  const [name, setName] = useState("");
  const [editing, setEditing] = useState(false);
  const [review, setReview] = useState<{ before: Data; id: string } | null>(null);
  const [undo, setUndo] = useState<{ before: Data; after: Data } | null>(null);
  const usage = useMemo(() => {
    const counts = new Map<string, number>();
    for (const row of [...draft.entries, ...draft.subscriptions]) {
      for (const id of kind === "context" ? new Set(row.context) : [row[kind]]) {
        counts.set(id, (counts.get(id) ?? 0) + 1);
      }
    }
    return counts;
  }, [draft, kind]);

  const add = (e: React.FormEvent) => {
    e.preventDefault();
    const n = name.trim();
    if (!n || tags.length >= 500) return;
    addTag(kind, n);
    setName("");
  };

  return (
    <section className={"tl" + (editing ? " editing" : "")}>
      <div className="tl-title">
        <h2>{title}</h2>
        <button
          type="button"
          className={"icon-btn" + (editing ? " active" : "")}
          onClick={() => setEditing((value) => !value)}
          aria-label={editing ? `Finish editing ${title}` : `Edit ${title}`}
          aria-pressed={editing}
          title={editing ? "Finish editing" : "Edit tags"}
        >
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
            <path d="M3 11.8 11.5 3.3l1.2 1.2-8.5 8.5L2 13.5zM10.7 4.1l1.2-1.2a1.1 1.1 0 0 1 1.6 0l.6.6a1.1 1.1 0 0 1 0 1.6l-1.2 1.2" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
          </svg>
        </button>
      </div>
      <p className="muted small">{hint}</p>
      <div className="tl-head">
        <span className="grow">Name</span>
        <span className="col">Font</span>
        <span className="col">Background</span>
        <span className="col-preview">Preview</span>
        <span className="col-x" />
      </div>
      {tags.map((t) => (
        <div key={t.id} className="tl-row">
          <input
            className="grow"
            maxLength={50}
            value={t.name}
            onChange={(e) => updateTag(kind, t.id, { name: e.target.value })}
            aria-label="Tag name"
          />
          <input
            className="col"
            type="color"
            disabled={!!t.parent}
            value={t.parent ? general.find((g) => g.id === t.id)?.color : t.color}
            onChange={(e) => updateTag(kind, t.id, { color: e.target.value })}
            aria-label="Font color"
          />
          <input
            className="col"
            type="color"
            disabled={!!t.parent}
            value={t.parent ? general.find((g) => g.id === t.id)?.bg : t.bg}
            onChange={(e) => updateTag(kind, t.id, { bg: e.target.value })}
            aria-label="Background color"
          />
          <span className="col-preview"><Chip tag={t.parent ? general.find((g) => g.id === t.id) : t} /></span>
          <small>{usage.get(t.id) ?? 0} uses{t.archived && " · Archived"}</small>
          {editing && <div className="organize-actions">
            {kind === "general" && !tags.some((child) => child.parent === t.id) && <label>Parent
              <select aria-label="Parent" value={t.parent ?? ""} onChange={(e) => updateTag(kind,t.id,{ parent:e.target.value })}>
                <option value="">Top level</option>{tags.filter((root) => root.id !== t.id && !root.parent && !root.archived)
                  .map((root) => <option key={root.id} value={root.id}>{root.name}</option>)}</select></label>}
            {kind === "specific" && <>
              <label><input type="checkbox" checked={!!t.pinned} onChange={(e) => updateTag(kind,t.id,{pinned:e.target.checked})} /> Pin</label>
              <label><input type="checkbox" checked={t.accent !== false} onChange={(e) => updateTag(kind,t.id,{accent:e.target.checked})} /> Calendar accent</label>
            </>}
            <button type="button" disabled={kind === "general" && tags.some((child) => child.parent === t.id)}
              onClick={() => updateTag(kind,t.id,{ archived:!t.archived })}>{t.archived ? "Restore" : "Archive"}</button>
            <button type="button" disabled={kind === "general" && tags.some((child) => child.parent === t.id)}
              onClick={() => setReview({ before:draft, id:t.id })}>Review uses</button>
          </div>}
        </div>
      ))}
      <form className="tl-add" onSubmit={add}>
        <input
          className="grow"
          maxLength={50}
          placeholder="New tag name"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <button className="btn primary" type="submit" disabled={tags.length >= 500}>Add</button>
        {tags.length >= 500 && <small className="muted">This list has reached its limit of 500.</small>}
      </form>
      {review && <ReviewLabels before={review.before} source={review.id} kind={kind} close={() => setReview(null)}
        applied={(after) => { setUndo({ before: review.before, after }); setReview(null); }} />}
      {undo?.after === draft && <button onClick={() => { if (undo && applyReview(undo.after,{ ...undo.before })) setUndo(null); }}>Undo label changes</button>}
    </section>
  );
}

export function TagManager() {
  const sections: { kind: Kind; title: string; hint: string }[] = [
    { kind: "general", title: "Categories", hint: "Broad categories shown in totals and summaries, such as Food or Transportation." },
    { kind: "specific", title: "Payees", hint: "Who you paid, such as a store or service." },
    { kind: "context", title: "Tags", hint: "Optional labels such as Date, Gift, or Travel. A payment can have several." },
  ];
  return (
    <div className="tags-page">
      <SlidingTabs
        label="Choose tags to edit"
        items={sections.map((section) => ({
          id: section.kind,
          label: section.title,
          content: <TagList {...section} />,
        }))}
      />
    </div>
  );
}
