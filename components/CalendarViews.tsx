"use client";

import { createContext, useContext, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { useAuth } from "@/lib/auth";
import { useLedger, type Kind } from "@/lib/store";

type Settings = { general: string; specific: string; context: string; color: Kind; group: Kind };
const defaults: Settings = { general: "", specific: "", context: "", color: "general", group: "general" };
const kinds: Kind[] = ["general", "specific", "context"];
const labels = { general: "Category", specific: "Payee", context: "Tag" };
function LabelIcon({ kind }: { kind: Kind }) {
  return (
    <svg className="label-icon" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {kind === "general" && <path d="M3 6V4a1 1 0 0 1 1-1h4l2 2h6a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6Z" />}
      {kind === "specific" && <path d="M4 17V9m12 8V9M3 17h14M8 17v-4h4v4M3 6l2-3h10l2 3v2a2 2 0 0 1-3.5 1.3 2.3 2.3 0 0 1-3.5 0 2.3 2.3 0 0 1-3.5 0A2 2 0 0 1 3 8V6Zm0 0h14" />}
      {kind === "context" && <path d="M3 4v5l7 7a1.4 1.4 0 0 0 2 0l4-4a1.4 1.4 0 0 0 0-2L9 3H4a1 1 0 0 0-1 1Zm3.5 2.5h.01" />}
    </svg>
  );
}

type Saved = { name: string; settings: Settings };
type State = { active: Settings; saved: Saved[] };
function valid(s: Settings) {
  return s && kinds.every((k) => typeof s[k] === "string") && kinds.includes(s.group) && kinds.includes(s.color);
}
function load(key: string): State {
  try {
    const data = JSON.parse(localStorage.getItem(key) ?? "null");
    if (valid(data?.active) && Array.isArray(data.saved) && data.saved.every((v: Saved) => typeof v.name === "string" && valid(v.settings))) return data;
  } catch { /* Start with the default view if browser storage is unavailable. */ }
  return { active: defaults, saved: [] };
}
const Context = createContext<{ state: State; change: (next: State) => void; storageError: string } | null>(null);
export function CalendarViewProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const key = "dayquid:views:1:" + user!.id;
  const [state,setState] = useState(() => load(key));
  const [storageError,setError] = useState("");
  function change(next: State) {
    setState(next);
    try { localStorage.setItem(key, JSON.stringify(next)); setError(""); }
    catch { setError("This browser could not save the view."); }
  }
  return <Context.Provider value={{state,change,storageError}}>{children}</Context.Provider>;
}
export function useCalendarView() {
  const ctx = useContext(Context)!;
  const { entries, subscriptions, general } = useLedger();
  const settings = ctx.state.active;
  return useMemo(() => {
    const categoryIds = new Set(general.filter((t) => t.id === settings.general || t.parent === settings.general).map((t) => t.id));
    function matches(e: {general:string; specific:string; context:string[]}) {
      return (!settings.general || categoryIds.has(e.general)) && (!settings.specific || e.specific === settings.specific) &&
        (!settings.context || e.context.includes(settings.context));
    }
    return { entries: entries.filter(matches), subscriptions: subscriptions.filter(matches), settings };
  }, [entries, subscriptions, general, settings]);
}
export function useViewGrouping() {
  const { state, change } = useContext(Context)!;
  return {
    current: kinds.indexOf(state.active.group),
    onSelect: (index: number) => change({ ...state, active: { ...state.active, group: kinds[index] } }),
  };
}

function sameSettings(left: Settings, right: Settings) {
  return kinds.every((key) => left[key] === right[key]) && left.group === right.group && left.color === right.color;
}

export function ViewControls() {
  const { state, change, storageError } = useContext(Context)!;
  const ledger = useLedger();
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  const [name, setName] = useState("");
  const [showSave, setShowSave] = useState(false);
  const active = state.active;
  const currentView = state.saved.find((view) => sameSettings(view.settings, active));
  const activeFilters = kinds.filter((kind) => active[kind]);
  const existing = state.saved.find((view) => view.name === name.trim());
  function setOption(key: keyof Settings, value: string) {
    change({ ...state, active: { ...active, [key]: value } });
  }
  function open() {
    setName(currentView?.name ?? "");
    setShowSave(false);
    dialog.current?.showModal();
  }
  function reset() {
    change({ ...state, active: defaults });
    setName("");
  }

  return (
    <div className="view-toolbar">
      <button className="btn view-trigger" type="button" aria-haspopup="dialog" onClick={open}>
        <span className="view-icon" aria-hidden="true" />
        <span>{currentView?.name ?? "Calendar view"}</span>
        <span className="view-chevron" aria-hidden="true" />
      </button>
      {activeFilters.map((kind) => (
        <button className="view-filter-pill" type="button" key={kind}
          aria-label={`Clear ${labels[kind].toLowerCase()} filter`} onClick={() => setOption(kind, "")}>
          <span>{ledger[kind].find((tag) => tag.id === active[kind])?.name ?? "Removed label"}</span>
          <span aria-hidden="true">×</span>
        </button>
      ))}
      <dialog className="view-dialog glass-dialog" ref={dialog} aria-labelledby={id}
        onClick={(event) => { if (event.target === event.currentTarget) dialog.current?.close(); }}>
        <div className="view-panel">
          <header className="panel-heading">
            <h2 id={id}>Calendar view</h2>
            <button className="btn panel-close" type="button" aria-label="Close calendar view" onClick={() => dialog.current?.close()}>×</button>
          </header>
          <section className="view-section" aria-label="Saved views">
            <h3>Saved views</h3>
            <div className="view-presets">
              <button type="button" className="view-preset" aria-pressed={sameSettings(active, defaults)} onClick={reset}>
                <span className="preset-icon" aria-hidden="true">▦</span> All spending
              </button>
              {state.saved.map((view) => (
                <button key={view.name} type="button" className="view-preset" aria-pressed={sameSettings(active, view.settings)}
                  onClick={() => { change({ ...state, active: view.settings }); setName(view.name); }}>
                  <span className="preset-icon" aria-hidden="true">◇</span><span>{view.name}</span>
                </button>
              ))}
            </div>
          </section>
          <section className="view-section" aria-label="Filters">
            <h3>Filter spending</h3>
            <div className="view-options">
              {kinds.map((kind) => (
                <label className="view-option" key={kind}>
                  <span><LabelIcon kind={kind} />{labels[kind]}</span>
                  <select aria-label={labels[kind]} value={active[kind]} onChange={(event) => setOption(kind, event.target.value)}>
                    <option value="">All</option>
                    {active[kind] && !ledger[kind].some((tag) => tag.id === active[kind]) &&
                      <option value={active[kind]}>Removed label</option>}
                    {ledger[kind].map((tag) => <option key={tag.id} value={tag.id}>{tag.name}</option>)}
                  </select>
                </label>
              ))}
            </div>
          </section>
          <section className="view-section view-display" aria-label="Display">
            <fieldset>
              <legend>Group totals by</legend>
              <div className="view-segments">
                {kinds.map((kind) => <button key={kind} type="button" aria-pressed={active.group === kind}
                  onClick={() => setOption("group", kind)}>{labels[kind]}</button>)}
              </div>
            </fieldset>
            <fieldset>
              <legend>Minimal calendar colors</legend>
              <div className="view-options">
                {kinds.map((kind) => <button className="color-choice" type="button" key={kind} aria-pressed={active.color === kind}
                  onClick={() => setOption("color", kind)}>
                  <LabelIcon kind={kind} />
                  {labels[kind]}
                </button>)}
              </div>
            </fieldset>
          </section>
          {showSave && (
            <form className="view-save-form" onSubmit={(event) => {
              event.preventDefault();
              if (!name.trim()) return;
              const saved = existing
                ? state.saved.map((view) => view === existing ? { ...view, settings: active } : view)
                : [...state.saved, { name: name.trim(), settings: active }];
              change({ ...state, saved });
              setShowSave(false);
            }}>
              <label>View name<input value={name} maxLength={50} onChange={(event) => setName(event.target.value)} /></label>
              <button type="submit" className="btn" disabled={!name.trim()}>{existing ? "Update" : "Save"}</button>
              {existing && <button className="btn view-delete" type="button" onClick={() => {
                change({ ...state, saved: state.saved.filter((view) => view !== existing) });
                setName("");
                setShowSave(false);
              }}>Delete</button>}
            </form>
          )}
          {storageError && <p className="err" role="alert">{storageError}</p>}
          <footer className="panel-footer">
            <button className="btn" type="button" aria-expanded={showSave} onClick={() => setShowSave(!showSave)}>Save or manage views</button>
            <button className="btn primary" type="button" onClick={() => dialog.current?.close()}>Done</button>
          </footer>
        </div>
      </dialog>
    </div>
  );
}
