"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import type { Tag } from "@/lib/store";
import { Chip } from "./Chip";

type SelectOption = { id: string; label: string; tag?: Tag; muted?: boolean };

export function OptionSelect({ label, options, value, onChange, placeholder }: {
  label: string;
  options: SelectOption[];
  value: string | null;
  onChange: (value: string) => void;
  placeholder?: string;
}) {
  const id = useId();
  const field = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const startAt = useRef(0);
  const [open, setOpen] = useState(false);
  const [placement, setPlacement] = useState({ above: false, maxHeight: 280 });
  const selected = options.find((option) => option.id === value);

  useEffect(() => {
    if (!open) return;
    const closeOutside = (event: PointerEvent) => {
      if (!field.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, [open]);

  useLayoutEffect(() => {
    if (!open || !trigger.current || !menu.current) return;
    const bounds = trigger.current.getBoundingClientRect();
    const dialog = field.current?.closest("dialog")?.getBoundingClientRect();
    const below = Math.min(window.innerHeight, dialog?.bottom ?? Infinity) - bounds.bottom - 8;
    const above = bounds.top - Math.max(0, dialog?.top ?? 0) - 8;
    const opensAbove = below < Math.min(menu.current.scrollHeight, 280) && above > below;
    setPlacement({ above: opensAbove, maxHeight: Math.max(40, Math.min(280, opensAbove ? above : below)) });
    menu.current.querySelectorAll("button")[startAt.current]?.focus({ preventScroll: true });
  }, [open]);

  function show(direction = 1) {
    const index = options.findIndex((option) => option.id === value);
    startAt.current = index >= 0 ? index : direction < 0 ? options.length - 1 : 0;
    setOpen(true);
  }

  function close() {
    trigger.current?.focus({ preventScroll: true });
    setOpen(false);
  }

  function pick(id: string) {
    onChange(id);
    close();
  }

  function navigate(event: KeyboardEvent<HTMLButtonElement>, current: number) {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      close();
      return;
    }
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      pick(options[current].id);
      return;
    }
    const last = options.length - 1;
    let next = current;
    switch (event.key) {
      case "ArrowDown": next = (current + 1) % options.length; break;
      case "ArrowUp": next = (current + last) % options.length; break;
      case "Home": next = 0; break;
      case "End": next = last; break;
      default: {
        if (event.key.length !== 1 || event.key === " " || event.ctrlKey || event.metaKey || event.altKey) return;
        const key = event.key.toLocaleLowerCase();
        for (let offset = 1; offset <= options.length; offset++) {
          const index = (current + offset) % options.length;
          if (options[index].label.toLocaleLowerCase().startsWith(key)) {
            next = index;
            break;
          }
        }
      }
    }
    event.preventDefault();
    menu.current?.querySelectorAll("button")[next]?.focus();
  }

  return <div ref={field} className="tsel option-select" onBlur={(event) => {
    if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
  }}>
    <button type="button" ref={trigger} className={`tsel-btn${open ? " open" : ""}`}
      aria-haspopup="listbox" aria-expanded={open} aria-controls={open ? id : undefined} aria-label={label}
      aria-describedby={`${id}-value`} disabled={!options.length}
      onClick={() => open ? close() : show()}
      onKeyDown={(event) => {
        if (event.key === "ArrowDown" || event.key === "ArrowUp") {
          event.preventDefault();
          show(event.key === "ArrowUp" ? -1 : 1);
        }
      }}>
      <span id={`${id}-value`} className={selected ? undefined : "muted"}>
        {selected?.tag ? <Chip tag={selected.tag} /> : selected?.label ?? placeholder}
      </span>
      <svg className="chev" width="10" height="6" viewBox="0 0 10 6" aria-hidden="true">
        <path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.4" />
      </svg>
    </button>
    {open && <div className="tsel-menu" ref={menu} id={id} role="listbox" aria-label={label}
      data-above={placement.above || undefined} style={{ maxHeight: placement.maxHeight }}>
      {options.map((option, index) => (
        <button type="button" role="option" key={option.id} tabIndex={-1} aria-selected={option.id === value}
          className={`tsel-opt${option.id === value ? " on" : ""}`} title={option.label}
          onKeyDown={(event) => navigate(event, index)} onClick={() => pick(option.id)}>
          {option.tag ? <Chip tag={option.tag} /> : <span className={option.muted ? "muted" : undefined}>{option.label}</span>}
        </button>
      ))}
    </div>}
  </div>;
}
