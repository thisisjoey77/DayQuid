"use client";

import { useEffect, useRef, useState } from "react";
import { money } from "@/lib/date";
import { useLedger, type Data, type Kind } from "@/lib/store";
import { changeAssignments } from "@/lib/organization";
import { OptionSelect } from "./OptionSelect";

export function ReviewLabels({ before, kind, source, close, applied }: {
  before: Data; kind: Kind; source: string; close: () => void; applied: (after: Data) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);
  const { applyReview, general, conflict, draft } = useLedger();
  const uses = (row: Data["entries"][number] | Data["subscriptions"][number]) =>
    kind === "context" ? row.context.includes(source) : row[kind] === source;
  const entries = before.entries.filter(uses);
  const subscriptions = before.subscriptions.filter(uses);
  const [payments, setPayments] = useState(new Set(entries.map((e) => e.id)));
  const [plans, setPlans] = useState(new Set(subscriptions.map((s) => s.id)));
  const [categorize, setCategorize] = useState(false);
  const [clear, setClear] = useState(false);
  const [target, setTarget] = useState("");
  const options = categorize || kind === "general" ? general : before[kind];
  const sourceName = before[kind].find((t) => t.id === source)?.name;
  const destination = options.find((t) => t.id === target)?.name ?? "Unassigned";
  const remove = !categorize && payments.size === entries.length && plans.size === subscriptions.length;
  function toggle(ids: Set<string>, id: string) {
    const next = new Set(ids);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  }
  function apply() {
    const after = changeAssignments(before, kind, source, target, payments, plans, categorize, clear);
    if (remove) after[kind] = after[kind].filter((tag) => tag.id !== source);
    if (applyReview(before, after)) applied(after);
  }
  return <dialog ref={dialog} onCancel={close} aria-label="Review label changes" className="tag-dialog glass-dialog">
    <h2>Review uses of {sourceName}</h2>
    {kind === "specific" && <div className="select-field"><span>Change</span>
      <OptionSelect label="Change" value={categorize ? "category" : "payee"}
        options={[{ id: "payee", label: "Replace payee" }, { id: "category", label: "Assign category" }]}
        onChange={(value) => { setCategorize(value === "category"); setTarget(""); }} />
    </div>}
    <div className="select-field"><span>Destination</span>
      <OptionSelect label="Destination" value={target} onChange={setTarget} options={[
        { id: "", label: "Unassigned" },
        ...options.filter((tag) => !tag.archived && (categorize || tag.id !== source)).map((tag) =>
          ({ id: tag.id, label: tag.name, tag })),
      ]} />
    </div>
    {categorize && <label className="check-label"><input type="checkbox" checked={clear} onChange={(e) => setClear(e.target.checked)} /> Clear payee on selected records</label>}
    <div className="review-uses">
      {entries.map((e) => <label className="check-label" key={e.id}><input type="checkbox" checked={payments.has(e.id)}
        onChange={() => setPayments(toggle(payments,e.id))} /> {e.date} · {money(e.amount)} · {e.note} · {general.find((g) => g.id === e.general)?.name ?? "Uncategorized"}</label>)}
      {subscriptions.map((s) => <label className="check-label" key={s.id}><input type="checkbox" checked={plans.has(s.id)}
        onChange={() => setPlans(toggle(plans,s.id))} /> Subscription · {s.plans.map((p) => p.startsOn + " " + money(p.amount) + " " + p.cadence).join(", ")} · {general.find((g) => g.id === s.general)?.name ?? "Uncategorized"}</label>)}
    </div>
    <p>{money(entries.filter((e) => payments.has(e.id)).reduce((sum,e) => sum + e.amount,0))} in selected payments will be grouped under {destination}.
      {plans.size > 0 && ` This also changes past and future charges for ${plans.size} selected subscriptions.`}
      {remove && ` The definition “${sourceName}” will be removed.`}</p>
    {(draft !== before || conflict) && <p role="alert">The calendar changed. Reopen the preview after resolving any save conflict.</p>}
    <div className="tag-dialog-actions"><button type="button" className="btn" onClick={close}>Cancel</button><button type="button" className="btn primary" disabled={draft !== before || !!conflict || (!remove && !payments.size && !plans.size)} onClick={apply}>Apply changes</button></div>
  </dialog>;
}
