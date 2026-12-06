"use client";

import { useEffect, useId, useRef, useState } from "react";
import { merchantPalette } from "@/lib/importPayees";
import { applyPayeeCleanup, planPayeeCleanup } from "@/lib/payeeCleanup";
import { useLedger, type Data } from "@/lib/store";
import { Chip } from "./Chip";

export function PayeeCleanup({ before, close, applied }: {
  before: Data;
  close: () => void;
  applied: (after: Data) => void;
}) {
  const { draft, saving, saveError, conflict, applyReview } = useLedger();
  const [groups] = useState(() => planPayeeCleanup(before));
  const [selected, setSelected] = useState(() => new Set(groups.flatMap(({ sources }) => sources.map(({ payee }) => payee.id))));
  const [error, setError] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  const stale = before !== draft;
  const blocked = stale || saving || !!saveError || !!conflict;
  const included = groups.flatMap(({ sources }) => sources).filter(({ payee }) => selected.has(payee.id));
  const payments = included.reduce((sum, source) => sum + source.payments, 0);
  const subscriptions = included.reduce((sum, source) => sum + source.subscriptions, 0);

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  function apply() {
    if (blocked || !selected.size) return;
    try {
      const after = applyPayeeCleanup(before, groups, selected);
      if (applyReview(before, after)) applied(after);
      else setError("Your calendar changed. Open the cleanup review again.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not clean up these payees.");
    }
  }

  return <dialog className="glass-dialog tag-dialog payee-cleanup-dialog" aria-labelledby={title} onCancel={close} ref={dialog}>
    <h2 id={title}>Review payee cleanup</h2>
    {groups.length ? <>
      <div className="payee-cleanup-groups">
        {groups.map(({ name, destination, sources }) => {
          const palette = merchantPalette(name);
          const target = destination ?? (palette ? { id: name, name, ...palette } : undefined);
          const createsPayee = !destination && sources.some((source) =>
            selected.has(source.payee.id) && (source.payments || source.subscriptions));
          return <fieldset key={name} className="payee-cleanup-group">
            <legend><Chip tag={target} fallback={name} />{createsPayee && <small className="muted">New payee</small>}</legend>
            {sources.map((source) => (
              <label className="payee-cleanup-source" key={source.payee.id}>
                <input type="checkbox" checked={selected.has(source.payee.id)} onChange={(event) => {
                  const checked = event.target.checked;
                  setSelected((current) => {
                    const next = new Set(current);
                    if (checked) next.add(source.payee.id);
                    else next.delete(source.payee.id);
                    return next;
                  });
                  setError("");
                }} />
                <Chip tag={source.payee} />
                <small className="muted">{usageLabel(source.payments, source.subscriptions) || "Unused"}</small>
              </label>
            ))}
          </fieldset>;
        })}
      </div>
      <p className="small" role="status">
        {selected.size} {selected.size === 1 ? "label" : "labels"} to remove
        {payments || subscriptions ? ` · ${usageLabel(payments, subscriptions)} to move` : ""}
      </p>
      {blocked && <p role="alert" className="err">
        {stale ? "Your calendar changed. Open the cleanup review again." : "Wait for the calendar save or resolve the save issue to continue."}
      </p>}
      {error && <p role="alert" className="err">{error}</p>}
    </> : <p className="muted">No recognizable statement labels to clean up.</p>}
    <div className="tag-dialog-actions">
      <button className="btn" type="button" autoFocus onClick={close}>{groups.length ? "Cancel" : "Close"}</button>
      {groups.length > 0 && <button className="btn primary" type="button" disabled={!selected.size || blocked} onClick={apply}>
        Apply cleanup
      </button>}
    </div>
  </dialog>;
}

function usageLabel(payments: number, subscriptions: number) {
  return [
    payments ? `${payments} ${payments === 1 ? "payment" : "payments"}` : "",
    subscriptions ? `${subscriptions} ${subscriptions === 1 ? "subscription" : "subscriptions"}` : "",
  ].filter(Boolean).join(" and ");
}
