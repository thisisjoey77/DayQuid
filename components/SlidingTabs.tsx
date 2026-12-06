"use client";

import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

export function SlidingTabs({ label, items, current, onSelect }: {
  current?: number;
  onSelect?: (index: number) => void;
  label: string;
  items: { id: string; label: string; content: ReactNode }[];
}) {
  const prefix = useId();
  const [localSelection, setSelected] = useState(0);
  const selected = current ?? localSelection;
  const [direction, setDirection] = useState<"next" | "previous">("next");
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const select = (index: number) => {
    if (index === selected) return;
    setDirection(index > selected ? "next" : "previous");
    setSelected(index);
    onSelect?.(index);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let next: number;
    switch (event.key) {
      case "ArrowRight": next = (index + 1) % items.length; break;
      case "ArrowLeft": next = (index + items.length - 1) % items.length; break;
      case "Home": next = 0; break;
      case "End": next = items.length - 1; break;
      default: return;
    }
    event.preventDefault();
    select(next);
    tabRefs.current[next]?.focus();
  };

  return (
    <>
      <div className="sliding-tabs" role="tablist" aria-label={label}>
        <span aria-hidden="true" className="sliding-tabs-indicator" style={{ width: `${100 / items.length}%`, transform: `translateX(${selected * 100}%)` }} />
        {items.map((item, index) => (
          <button
            key={item.id}
            ref={(element) => { tabRefs.current[index] = element; }}
            id={`${prefix}-tab-${item.id}`}
            type="button"
            role="tab"
            aria-selected={selected === index}
            aria-controls={`${prefix}-panel-${item.id}`}
            tabIndex={selected === index ? 0 : -1}
            onClick={() => select(index)}
            onKeyDown={(event) => onKeyDown(event, index)}
          >
            {item.label}
          </button>
        ))}
      </div>
      {items.map((item, index) => (
        <div
          key={item.id}
          id={`${prefix}-panel-${item.id}`}
          role="tabpanel"
          aria-labelledby={`${prefix}-tab-${item.id}`}
          hidden={selected !== index}
          className={`sliding-panel slide-${direction}`}
        >
          {item.content}
        </div>
      ))}
    </>
  );
}
