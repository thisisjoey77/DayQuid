"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { merchantPalette } from "@/lib/importPayees";
import { useLedger, type Data, type Kind } from "@/lib/store";
import { OptionSelect } from "./OptionSelect";
import { PayeeCleanup } from "./PayeeCleanup";
import { Chip } from "./Chip";
import { ReviewLabels } from "./ReviewLabels";
import { SlidingTabs } from "./SlidingTabs";

function TagList({ kind, title, singular }: { kind: Kind; title: string; singular: string }) {
  const { draft, tag, addTag, updateTag, applyReview, saving, saveError, conflict } = useLedger();
  const tags = draft[kind];
  const [name, setName] = useState("");
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState("");
  const [review, setReview] = useState<{ before: Data; id: string } | null>(null);
  const [cleanup, setCleanup] = useState<Data | null>(null);
  const [undo, setUndo] = useState<{ before: Data; after: Data; message: string } | null>(null);
  const usage = useMemo(() => {
    const counts = new Map<string, number>();
    for (const row of [...draft.entries, ...draft.subscriptions]) {
      for (const id of kind === "context" ? new Set(row.context) : [row[kind]]) {
        counts.set(id, (counts.get(id) ?? 0) + 1);
      }
    }
    return counts;
  }, [draft, kind]);
  const visible = tags.filter((item) => (tag(kind, item.id)?.name ?? item.name).toLowerCase().includes(query.trim().toLowerCase()));
  const parents = kind === "general" ? tags.filter((item) => !item.parent && !item.archived) : [];

  return (
    <section className="organize-list" aria-label={title}>
      <div className="organize-toolbar">
        <input type="search" aria-label={`Search ${title.toLowerCase()}`} placeholder={`Search ${title.toLowerCase()}`}
          value={query} onChange={(event) => setQuery(event.target.value)} />
        <form onSubmit={(event) => {
          event.preventDefault();
          const id = addTag(kind, name);
          if (id) { setName(""); setQuery(""); setEditing(id); }
        }}>
          <input aria-label={`New ${singular} name`} placeholder={`New ${singular}`} maxLength={50}
            value={name} onChange={(event) => setName(event.target.value)} />
          <button className="btn primary" type="submit" disabled={!name.trim() || tags.length >= 500}>Add</button>
        </form>
        {kind === "specific" && <button className="btn" type="button" disabled={saving || !!saveError || !!conflict}
          onClick={() => setCleanup(draft)}>Review cleanup</button>}
      </div>
      {tags.length >= 500 && <p className="muted small">This list has reached its limit of 500.</p>}
      {undo?.after === draft && (
        <div className="organize-notice" role="status">
          <span>{saving ? "Saving calendar…" : undo.message}</span>
          <button type="button" className="btn" disabled={saving || !!saveError || !!conflict} onClick={() => {
            if (applyReview(undo.after, { ...undo.before })) setUndo(null);
          }}>Undo</button>
        </div>
      )}
      <div className="organize-cards">
        {visible.length === 0 && <p className="empty">{query ? "No matching labels." : `No ${title.toLowerCase()} yet.`}</p>}
        {visible.map((item) => {
          const display = tag(kind, item.id) ?? item;
          const expanded = editing === item.id;
          const hasChildren = kind === "general" && tags.some((child) => child.parent === item.id);
          const count = usage.get(item.id) ?? 0;
          const palette = kind === "specific" ? merchantPalette(item.name) : undefined;
          return (
            <article className="organize-card" key={item.id}>
              <div className="organize-row">
                <div className="organize-label">
                  <Chip tag={display} />
                  <span className="muted small">
                    {count} {count === 1 ? "use" : "uses"}{item.pinned && " · Pinned"}{item.archived && " · Archived"}
                  </span>
                </div>
                <button type="button" className="btn" aria-expanded={expanded} aria-label={`${expanded ? "Done editing" : "Edit"} ${display.name}`}
                  onClick={() => setEditing(expanded ? "" : item.id)}>{expanded ? "Done" : "Edit"}</button>
              </div>
              {expanded && (
                <div className="organize-editor">
                  <div className="organize-fields">
                    <label>Name<input maxLength={50} defaultValue={item.name}
                      onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }}
                      onBlur={(event) => {
                        const name = event.currentTarget.value.trim() || item.name;
                        event.currentTarget.value = name;
                        if (name !== item.name) updateTag(kind, item.id, { name });
                      }} /></label>
                    {kind === "general" && !hasChildren && (
                      <div className="select-field"><span>Parent category</span>
                        <OptionSelect label="Parent category" value={item.parent ?? ""}
                          onChange={(value) => updateTag(kind, item.id, { parent: value })}
                          options={[
                            { id: "", label: "Top level" },
                            ...(item.parent && !parents.some((parent) => parent.id === item.parent)
                              ? [{ id: item.parent, label: tag(kind, item.parent)?.name ?? "Current parent" }] : []),
                            ...parents.filter((parent) => parent.id !== item.id).map((parent) =>
                              ({ id: parent.id, label: parent.name, tag: parent })),
                          ]} />
                      </div>
                    )}
                    <div className="organize-colors">
                      <label>Text<input type="color" value={display.color} disabled={!!item.parent} onChange={(event) => updateTag(kind, item.id, { color: event.target.value })} /></label>
                      <label>Fill<input type="color" value={display.bg} disabled={!!item.parent} onChange={(event) => updateTag(kind, item.id, { bg: event.target.value })} /></label>
                    </div>
                  </div>
                  <div className="organize-actions">
                    {kind === "specific" && <div className="organize-toggles">
                      <label className="check-label"><input type="checkbox" checked={!!item.pinned}
                        onChange={(event) => updateTag(kind, item.id, { pinned: event.target.checked })} /> Pin payee</label>
                      <label className="check-label"><input type="checkbox" checked={item.accent !== false}
                        onChange={(event) => updateTag(kind, item.id, { accent: event.target.checked })} /> Calendar accent</label>
                    </div>}
                    {!hasChildren && <div className="organize-buttons">
                      {palette && (palette.color.toLowerCase() !== item.color.toLowerCase() || palette.bg.toLowerCase() !== item.bg.toLowerCase()) &&
                        <button type="button" className="btn" onClick={() => updateTag(kind, item.id, palette)}>Use default colors</button>}
                      <button type="button" className="btn" disabled={!!item.archived && !!item.parent && !!tag(kind, item.parent)?.archived}
                        onClick={() => updateTag(kind, item.id, { archived: !item.archived })}>{item.archived ? "Restore" : "Archive"}</button>
                      <button type="button" className="btn" onClick={() => setReview({ before: draft, id: item.id })}>Review uses</button>
                    </div>}
                  </div>
                  {hasChildren && <p className="muted small">Move child categories to archive or replace this category.</p>}
                </div>
              )}
            </article>
          );
        })}
      </div>
      {review && <ReviewLabels before={review.before} source={review.id} kind={kind} close={() => setReview(null)}
        applied={(after) => { setUndo({ before: review.before, after, message: "Label changes applied." }); setReview(null); }} />}
      {cleanup && <PayeeCleanup before={cleanup} close={() => setCleanup(null)}
        applied={(after) => { setUndo({ before: cleanup, after, message: "Payees cleaned up." }); setCleanup(null); }} />}
    </section>
  );
}

const sections: { kind: Kind; title: string; singular: string }[] = [
  { kind: "general", title: "Categories", singular: "category" },
  { kind: "specific", title: "Payees", singular: "payee" },
  { kind: "context", title: "Tags", singular: "tag" },
];

export function TagManager() {
  return (
    <div className="tags-page organize-page">
      <div className="organize-heading">
        <h1>Organize</h1>
        <Link className="btn organize-tool" href="/tags/payee-categories">
          <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.4"
            strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M8.5 2.5h3l.4 1.8 1.3.7 1.8-.5 1.5 2.6-1.3 1.3v1.7l1.3 1.4-1.5 2.6-1.8-.5-1.3.7-.4 1.9h-3l-.4-1.9-1.3-.7-1.8.5-1.5-2.6 1.3-1.4V8.4L3.5 7.1 5 4.5l1.8.5 1.3-.7z" />
            <circle cx="10" cy="9.3" r="2.4" />
          </svg>
          Payee categories
        </Link>
      </div>
      <SlidingTabs label="Organize labels" items={sections.map((section) => ({
        id: section.kind, label: section.title, content: <TagList {...section} />,
      }))} />
    </div>
  );
}
