"use client";

import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { useAuth } from "@/lib/auth";
import { useLedger, type Kind } from "@/lib/store";

type Settings = { general: string; specific: string; context: string; color: Kind; group: Kind };
const defaults: Settings = { general: "", specific: "", context: "", color: "general", group: "general" };
const kinds: Kind[] = ["general", "specific", "context"];
const labels = { general: "Category", specific: "Payee", context: "Tag" };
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

export function ViewControls() {
  const {state,change,storageError} = useContext(Context)!;
  const ledger = useLedger();
  const [name,setName] = useState("");
  const active = state.active;
  const filters = kinds.filter((k) => active[k]).map((k) => ledger[k].find((t) => t.id === active[k])?.name ?? "Removed label");
  return <details><summary>Calendar view{filters.length > 0 && " · " + filters.join(" / ")}</summary>
    <div className="view-controls">
      <label>Saved view <select aria-label="Saved view" value="" onChange={(e) => { const v = state.saved.find((s) => s.name === e.target.value); if (v) { change({...state,active:v.settings}); setName(v.name); } }}>
        <option value="">Choose view</option>{state.saved.map((v) => <option key={v.name}>{v.name}</option>)}</select></label>
      {kinds.map((k) => <label key={k}>{labels[k]} <select aria-label={labels[k]} value={active[k]} onChange={(e) => change({...state,active:{...active,[k]:e.target.value}})}>
        <option value="">All</option>{active[k] && !ledger[k].some(t=>t.id===active[k]) && <option value={active[k]}>Removed label</option>}
        {ledger[k].map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>)}
      {(["group","color"] as const).map((key) => <label key={key}>{key === "group" ? "Group by" : "Minimal calendar color"} <select
        aria-label={key === "group" ? "Group by" : "Minimal calendar color"} value={active[key]} onChange={(e) => change({...state,active:{...active,[key]:e.target.value as Kind}})}>
        {kinds.map((k) => <option key={k} value={k}>{labels[k]}</option>)}</select></label>)}
      <input placeholder="View name" aria-label="View name" maxLength={50} value={name} onChange={(e) => setName(e.target.value)} />
      <button disabled={!name.trim()} onClick={() => change({...state,saved:[...state.saved.filter((v) => v.name !== name.trim()),{name:name.trim(),settings:active}]})}>
        {state.saved.some(v=>v.name===name.trim()) ? "Update view" : "Save view"}</button>
      <button disabled={!state.saved.some(v=>v.name===name.trim())} onClick={() => {change({...state,saved:state.saved.filter(v=>v.name!==name.trim())}); setName("");}}>Delete view</button>
      <button onClick={() => {change({...state,active:defaults}); setName("");}}>Reset view</button>
      {storageError && <p role="alert">{storageError}</p>}
    </div></details>;
}
