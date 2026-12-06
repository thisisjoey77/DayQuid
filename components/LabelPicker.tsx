"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { Tag } from "@/lib/store";
import { Chip } from "./Chip";

export function LabelPicker({ label, placeholder, tags, value, onChange, onCreate, closeOnPick = false }: {
  label: string;
  placeholder: string;
  tags: Tag[];
  value: string[];
  onChange: (ids: string[]) => void;
  onCreate?: (name: string) => string;
  closeOnPick?: boolean;
}) {
  const listId = useId();
  const field = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(-1);
  const normalized = query.trim().toLocaleLowerCase();
  const selected = new Set(value);
  const available = tags.filter((tag) => !tag.archived || selected.has(tag.id) || !onCreate);
  const matches = available.filter((tag) => tag.name.toLocaleLowerCase().includes(normalized));
  const canCreate = !!onCreate && !!normalized && query.trim().length <= 50 && tags.length < 500 &&
    !tags.some((tag) => tag.name.trim().toLocaleLowerCase() === normalized);
  const count = matches.length + Number(canCreate);

  function close() {
    setOpen(false);
    setQuery("");
    setActive(-1);
  }
  useEffect(() => {
    if (!open) return;
    function outside(event: PointerEvent) {
      if (!field.current?.contains(event.target as Node)) close();
    }
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);

  useEffect(() => {
    if (open && closeOnPick) input.current?.focus();
  }, [open, closeOnPick]);

  function pick(index: number) {
    const match = matches[index];
    const id = match?.id ?? (canCreate ? onCreate?.(query.trim()) : "");
    if (!id) return;
    onChange(selected.has(id) ? value.filter((item) => item !== id) : [...value, id]);
    setQuery("");
    setActive(-1);
    if (closeOnPick) {
      close();
      trigger.current?.focus();
    }
  }

  return (
    <div className={`tsel label-picker${closeOnPick ? " entry-label-picker" : ""}`} ref={field} onBlur={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget)) close();
    }}>
      {closeOnPick && (
        <button type="button" ref={trigger} className={`tsel-btn${open ? " open" : ""}`} aria-label={label}
          aria-haspopup="listbox" aria-expanded={open} onClick={() => open ? close() : setOpen(true)}
          onKeyDown={(event) => { if (event.key === "ArrowDown") { event.preventDefault(); setOpen(true); } }}>
          <span className={value.length ? undefined : "muted"}>{value.length ? `${label} (${value.length})` : placeholder}</span>
          <span className="view-chevron" aria-hidden="true" />
        </button>
      )}
      <div className={closeOnPick ? "tsel-menu label-picker-popover" : "label-picker-field"} hidden={closeOnPick && !open}>
        <input ref={input} type="text" role="combobox" aria-label={closeOnPick ? "Search tags" : label}
          aria-autocomplete="list" aria-expanded={open} aria-controls={open ? listId : undefined}
          aria-activedescendant={open && active >= 0 && active < count ? `${listId}-${active}` : undefined}
          value={query} placeholder={!closeOnPick && value.length ? `${value.length} selected` : closeOnPick ? "Search or add a tag" : placeholder}
          autoComplete="off" onFocus={() => setOpen(true)} onClick={() => setOpen(true)}
          onChange={(event) => { setQuery(event.target.value); setActive(-1); setOpen(true); }}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing) return;
            if (event.key === "Escape" && open) {
              event.preventDefault();
              event.stopPropagation();
              close();
              if (closeOnPick) trigger.current?.focus();
            }
            if (event.key === "ArrowDown" || event.key === "ArrowUp") {
              event.preventDefault();
              setOpen(true);
              if (count) {
                const next = active < 0 ? (event.key === "ArrowDown" ? 0 : count - 1)
                  : (active + (event.key === "ArrowDown" ? 1 : count - 1)) % count;
                setActive(next);
                document.getElementById(`${listId}-${next}`)?.scrollIntoView({ block: "nearest" });
              }
            }
            if (event.key === "Enter" && open) {
              event.preventDefault();
              if (count) pick(active >= 0 ? active : matches.length === 1 || !canCreate ? 0 : matches.length);
            }
          }} />
        {open && (
          <div className={closeOnPick ? "label-options" : "tsel-menu label-options"} id={listId}
            role="listbox" aria-label={`${label} options`} aria-multiselectable="true">
            {matches.map((tag, index) => (
              <button key={tag.id} type="button" tabIndex={-1} id={`${listId}-${index}`}
                role="option" aria-selected={selected.has(tag.id)} className={`tsel-opt${active === index ? " on" : ""}`}
                onMouseDown={(event) => event.preventDefault()} onClick={() => pick(index)}>
                <Chip tag={tag} />
                {selected.has(tag.id) && <span className="picker-check" aria-hidden="true">✓</span>}
              </button>
            ))}
            {canCreate && (
              <button type="button" tabIndex={-1} id={`${listId}-${matches.length}`} role="option" aria-selected={false}
                className={`tsel-opt${active === matches.length ? " on" : ""}`}
                onMouseDown={(event) => event.preventDefault()} onClick={() => pick(matches.length)}>Add “{query.trim()}”</button>
            )}
            {count === 0 && <p className="picker-empty muted small" role="status">{query ? "No matches" : "No options yet"}</p>}
          </div>
        )}
      </div>
    </div>
  );
}
