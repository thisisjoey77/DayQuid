"use client";

import { useId, useMemo, useState } from "react";
import { useLedger } from "@/lib/store";
import { rankPayees, type PayeeChoice } from "@/lib/payees";
import { Chip } from "./Chip";

export function PayeeField({ value, onChange }: {
  value: PayeeChoice;
  onChange: (choice: PayeeChoice) => void;
}) {
  const { specific, entries } = useLedger();
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const ranked = useMemo(() => open ? rankPayees(specific, entries) : [], [open, specific, entries]);
  const nameCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const tag of ranked) {
      const key = tag.name.trim().toLowerCase();
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return counts;
  }, [ranked]);
  const selected = specific.find((tag) => tag.id === value.id);
  const query = value.text.trim().toLowerCase();
  const matches = ranked.filter((tag) => tag.name.toLowerCase().includes(query));
  const archivedMatch = specific.some((tag) => tag.archived && tag.name.trim().toLowerCase() === query);
  const canCreate = !archivedMatch && !!query && !matches.some((tag) => tag.name.trim().toLowerCase() === query) && specific.length < 500;
  const count = matches.length + Number(canCreate);
  function pick(index: number) {
    const existing = matches[index];
    onChange(existing ? { id: existing.id, text: "" } : { id: "", text: value.text.trim() });
    setOpen(false);
    setActive(-1);
  }

  return (
    <div className="tsel payee-field" onBlur={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
    }}>
      <input aria-label="Payee" placeholder="Payee (optional)" role="combobox"
        autoComplete="off" aria-autocomplete="list" aria-expanded={open} aria-controls={listId}
        aria-activedescendant={open && active >= 0 ? `${listId}-${active}` : undefined}
        value={selected?.name ?? (value.id || value.text)}
        onFocus={() => { setOpen(true); setActive(-1); }}
        onChange={(event) => { onChange({ id: "", text: event.target.value }); setOpen(true); setActive(-1); }}
        onKeyDown={(event) => {
          if (event.key === "Escape") { event.preventDefault(); setOpen(false); }
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            setOpen(true);
            setActive((old) => Math.max(-1, Math.min(count - 1, old + (event.key === "ArrowDown" ? 1 : -1))));
          }
          if (event.key === "Enter" && open && (active >= 0 || canCreate)) {
            event.preventDefault();
            pick(active >= 0 ? active : matches.length);
          }
        }}
      />
      {open && <div className="tsel-menu" id={listId} role="listbox" aria-label="Payee suggestions">
        {matches.map((tag, index) => (
          <button type="button" role="option" tabIndex={-1} key={tag.id} id={`${listId}-${index}`}
            aria-selected={active === index || selected?.id === tag.id}
            className={"tsel-opt" + (active === index ? " on" : "")}
            onMouseDown={(event) => event.preventDefault()} onClick={() => pick(index)}>
            <Chip tag={tag} />
            {(nameCounts.get(tag.name.trim().toLowerCase()) ?? 0) > 1 &&
              <small>{tag.id.slice(-8)}</small>}
          </button>
        ))}
        {archivedMatch && !matches.length && <span className="tsel-opt">Restore this payee in Organize to use it again.</span>}
        {canCreate && <button type="button" role="option" tabIndex={-1} id={`${listId}-${matches.length}`}
          className={"tsel-opt" + (active === matches.length ? " on" : "")} aria-selected={active === matches.length}
          onMouseDown={(event) => event.preventDefault()} onClick={() => pick(matches.length)}>Use “{value.text.trim()}”</button>}
      </div>}
    </div>
  );
}
