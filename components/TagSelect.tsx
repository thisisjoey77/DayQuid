"use client";

import { useEffect, useRef, useState } from "react";
import { useLedger, type Tag } from "@/lib/store";
import { Chip } from "./Chip";

export function TagSelect({
  value,
  onChange,
  tags,
  placeholder,
  label,
}: {
  value: string;
  onChange: (id: string) => void;
  tags: Tag[];
  placeholder: string;
  label: string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const selected = tags.find((t) => t.id === value);

  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  const pick = (id: string) => {
    onChange(id);
    setOpen(false);
  };

  return (
    <div className="tsel" ref={ref}>
      <button
        type="button"
        className={"tsel-btn" + (open ? " open" : "")}
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={label}
      >
        {selected ? <Chip tag={selected} /> : <span className="muted">{placeholder}</span>}
        <svg className="chev" width="10" height="6" viewBox="0 0 10 6" aria-hidden="true">
          <path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.4" />
        </svg>
      </button>
      {open && (
        <div className="tsel-menu" role="listbox">
          <button type="button" role="option" className="tsel-opt" onClick={() => pick("")}>
            <span className="muted">None</span>
          </button>
          {tags.filter((t) => !t.archived || t.id === value).map((t) => (
            <button
              type="button"
              key={t.id}
              role="option"
              aria-selected={t.id === value}
              className={"tsel-opt" + (t.id === value ? " on" : "")}
              onClick={() => pick(t.id)}
            >
              <Chip tag={t} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function ContextSelect({
  value,
  onChange,
  tags,
  placeholder = "Tags (optional)",
}: {
  value: string[];
  onChange: (ids: string[]) => void;
  tags: Tag[];
  placeholder?: string;
}) {
  const [name, setName] = useState("");
  const { addTag } = useLedger();
  function create() {
    const id = addTag("context", name);
    if (id) { onChange([...value, id]); setName(""); }
  }
  return (
    <details className="tsel context-select">
      <summary className="tsel-btn">
        <span>{value.length ? `Tags (${value.length})` : placeholder}</span>
        <span className="view-chevron" aria-hidden="true" />
      </summary>
      <div className="tsel-menu">
        <div className="inline-tag-create"><input aria-label="New tag name" placeholder="New tag" maxLength={50} value={name} onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); create(); } }} />
        <button type="button" className="btn" disabled={!name.trim() || tags.length >= 500} onClick={create}>Add tag</button></div>
        {tags.filter((tag) => !tag.archived || value.includes(tag.id)).map((tag) => (
          <label key={tag.id} className="tsel-opt context-option check-label">
            <input
              type="checkbox"
              checked={value.includes(tag.id)}
              onChange={(event) => onChange(
                event.target.checked ? [...value, tag.id] : value.filter((id) => id !== tag.id),
              )}
            />
            <Chip tag={tag} />
          </label>
        ))}
      </div>
    </details>
  );
}
